export {};
/*
 * Page /abonnement-leo : quel formulaire montrer, et la suite donnée à chaque
 * réponse de `leo-checkout`. Lancer : npx tsx scripts/test-leo-helcim.ts
 */
process.env.NEXT_PUBLIC_CONTINUITE_API_URL = 'https://api.test/functions/v1';
// Un site en production où la variable de simulation traînerait : tout ce qui suit passe par le vrai `fetch`.
Object.assign(process.env, { NODE_ENV: 'production', NEXT_PUBLIC_LEO_MOCK: '1' });
(globalThis as any).window = {};
import { compteur } from './outils/faux-navigateur';

const { check, finir } = compteur();
const memes = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

type Faux = { statut: number; corps?: unknown; brut?: string } | 'panne' | 'jamais';
let reponse: Faux = 'panne';
let appels: { url: string; init: any }[] = [];
const fauxFetch = (async (url: any, init: any) => {
  appels.push({ url: String(url), init });
  if (reponse === 'jamais') return new Promise(() => {});
  if (reponse === 'panne') throw new TypeError('Failed to fetch');
  return new Response(reponse.brut ?? JSON.stringify(reponse.corps ?? {}), { status: reponse.statut });
}) as typeof fetch;
globalThis.fetch = fauxFetch;

const OFFRE = [
  { formule: 'mensuel', intervalle_mois: 1, montant_cents: 2999, total_cents: 3448 },
  { formule: 'annuel', intervalle_mois: 12, montant_cents: 27999, total_cents: 32192 },
];

(async () => {
  const L = await import('../lib/leo/logique');
  const api = await import('../lib/leo/api');

  console.log('leo-offre');
  const lue = (corps: unknown, statut = 200) => L.lireOffre({ statut, corps: corps as any });
  const helcim = lue({ processeur: 'helcim', offre: OFFRE });
  const stripe = lue({ processeur: 'stripe', offre: OFFRE });
  check('les deux totaux, taxes comprises', memes(helcim, { processeur: 'helcim', totaux: { mensuel: 3448, annuel: 32192 } }), helcim);
  check('processeur stripe', stripe?.processeur === 'stripe', stripe);
  for (const [nom, corps] of Object.entries({
    'corps vide': {},
    'sans processeur': { offre: OFFRE },
    'processeur inconnu': { processeur: 'autre', offre: OFFRE },
    'sans prix': { processeur: 'helcim' },
    'offre qui n’est pas une liste': { processeur: 'helcim', offre: 'x' },
    'une seule formule': { processeur: 'helcim', offre: [OFFRE[0]] },
    'total absent': { processeur: 'helcim', offre: [OFFRE[0], { formule: 'annuel' }] },
    'total à zéro': { processeur: 'helcim', offre: [OFFRE[0], { ...OFFRE[1], total_cents: 0 }] },
    'total en texte': { processeur: 'helcim', offre: [OFFRE[0], { ...OFFRE[1], total_cents: '32192' }] },
    'lignes nulles': { processeur: 'helcim', offre: [null, null] },
  })) check(`${nom} : illisible`, lue(corps) === null, lue(corps));
  check('500, même avec un bon corps : illisible', lue({ processeur: 'helcim', offre: OFFRE }, 500) === null);

  console.log('quel formulaire');
  check('helcim : le nouveau', L.choisirFormulaire(helcim, false) === 'helcim');
  check('stripe : GHL', L.choisirFormulaire(stripe, false) === 'ghl');
  check('stripe, page d’essai : le nouveau', L.choisirFormulaire(stripe, true) === 'helcim');
  check('panne : GHL', L.choisirFormulaire(null, false) === 'ghl');
  check('panne, page d’essai : GHL, jamais un paiement sans son total', L.choisirFormulaire(null, true) === 'ghl');
  check('?essai=1 seulement', L.estEssai('?essai=1') && L.estEssai('?utm_source=x&essai=1') && !L.estEssai('') && !L.estEssai('?essai=0') && !L.estEssai('?essai=11'));

  console.log('le délai');
  reponse = { statut: 200, corps: { processeur: 'helcim', offre: OFFRE } }; appels = [];
  check('réponse à temps', memes(await api.getOffre(), helcim));
  check('GET, sans corps ni autorisation', appels.length === 1 && appels[0].url === 'https://api.test/functions/v1/leo-offre' && !appels[0].init?.method && !appels[0].init?.headers && !appels[0].init?.body, appels);
  reponse = 'jamais';
  const debut = Date.now();
  check('jamais de réponse : aucune offre', (await api.getOffre(40)) === null && Date.now() - debut < 1000);
  check('5 secondes par défaut', api.DELAI_OFFRE_MS === 5000);
  reponse = 'panne';
  check('réseau coupé : aucune offre, sans rejet', (await api.getOffre()) === null);
  reponse = { statut: 200, brut: '<html>' };
  check('pas du JSON : aucune offre', (await api.getOffre()) === null);
  reponse = { statut: 200, brut: 'null' };
  check('JSON `null` : aucune offre', (await api.getOffre()) === null);

  console.log('leo-checkout');
  const demande = { formule: 'annuel' as const, prenom: 'M', nom: 'T', courriel: 'm@x.ca', telephone: '5145550000', turnstile_token: 'jeton' };
  const vendre = async (r: Faux) => { reponse = r; appels = []; return api.vendre(demande) as Promise<any>; };
  let v = await vendre({ statut: 200, corps: { processeur: 'helcim', checkout_token: 'chk', session_id: 'hlc_1' } });
  check('fenêtre Helcim', memes(v, { type: 'helcim', checkoutToken: 'chk', sessionId: 'hlc_1' }), v);
  check('la demande du contrat, telle quelle', appels[0].url.endsWith('/leo-checkout') && appels[0].init.method === 'POST' && memes(JSON.parse(appels[0].init.body), demande), appels);
  v = await vendre({ statut: 200, corps: { deja_paye: true, session_id: 'hlc_1' } });
  check('déjà payé : page merci, aucune fenêtre', memes(v, { type: 'merci', sessionId: 'hlc_1' }), v);
  v = await vendre({ statut: 200, corps: { formulaire: true } });
  check('formulaire : retour à GHL', memes(v, { type: 'formulaire' }), v);
  const REFUS = 'Léo ne peut pas être activé avec ce courriel. Si tu as déjà Léo, ouvre ton abonnement dans l’app NEO. Sinon, utilise le courriel de ton compte NEO ou écris-nous.';
  v = await vendre({ statut: 409, corps: { erreur: 'courriel_non_admissible', message: REFUS } });
  check('409 : le message du serveur, sous le courriel', memes(v, { type: 'courriel', message: REFUS }), v);
  v = await vendre({ statut: 409, corps: {} });
  check('409 sans message : le même texte', memes(v, { type: 'courriel', message: REFUS }), v);
  for (const [nom, r] of Object.entries({
    'réponse vide': { statut: 200, corps: {} },
    'fenêtre sans jeton': { statut: 200, corps: { processeur: 'helcim', session_id: 'hlc_1' } },
    'réponse Stripe, impossible ici': { statut: 200, corps: { client_secret: 'cs_1' } },
    '`formulaire` qui n’est pas `true`': { statut: 200, corps: { formulaire: 'non' } },
    '500 sans JSON': { statut: 500, brut: '<html>' },
    'succès sous un statut d’erreur': { statut: 502, corps: { processeur: 'helcim', checkout_token: 'chk', session_id: 'hlc_1' } },
  } as Record<string, Faux>)) {
    v = await vendre(r);
    check(`${nom} : une erreur, rien n’est ouvert`, v.type === 'erreur' && !!v.message, v);
  }
  // Les vrais textes du serveur, au vouvoiement (_shared/continuiteVente.ts).
  for (const [statut, erreur, message] of [
    [400, 'captcha_invalide', 'La vérification anti-robot a échoué. Rechargez la page et réessayez.'],
    [429, 'trop_de_tentatives', 'Trop de tentatives. Réessayez dans quelques minutes.'],
    [400, 'prix_invalide', 'Ce forfait n’est pas disponible. Rechargez la page.'],
    [400, 'courriel_invalide', 'Ce courriel n’est pas valide. Vérifiez-le.'],
    [503, 'erreur_serveur', 'Une erreur est survenue. Réessayez dans un instant ou écrivez-nous.'],
  ] as const) {
    v = await vendre({ statut, corps: { erreur, message } });
    check(`${erreur} : au tutoiement`, v.type === 'erreur' && v.message !== message && !/ez\b/.test(v.message.replaceAll('chez', '')), v);
  }
  for (const erreur of ['nouveau_code', 'toString']) {
    v = await vendre({ statut: 400, corps: { erreur, message: 'Texte du serveur.' } });
    check(`${erreur}, inconnu ici : le message du serveur`, memes(v, { type: 'erreur', message: 'Texte du serveur.' }), v);
  }
  v = await vendre({ statut: 403, corps: { erreur: 'captcha_invalide' } });
  check('code connu sans message : son texte', v.type === 'erreur' && /anti-robot/.test(v.message), v);
  v = await vendre('panne');
  check('réseau : vérifie ta connexion', v.type === 'erreur' && /connexion/.test(v.message), v);

  console.log('un paiement Helcim peut-être passé');
  const F = await import('../lib/leo/fenetre');
  check('stockage absent : aucune note, aucun plantage', (F.noterFenetre(), F.fenetreNotee() === false));
  const boite = new Map<string, string>();
  (window as any).localStorage = { getItem: (k: string) => boite.get(k) ?? null, setItem: (k: string, x: string) => void boite.set(k, x), removeItem: (k: string) => void boite.delete(k) };
  const T = 1_800_000_000_000, H = 3600_000;
  check('rien de noté', !F.fenetreNotee(T));
  F.noterFenetre(T);
  check('notée, pendant 24 h', F.fenetreNotee(T) && F.fenetreNotee(T + 24 * H - 1) && !F.fenetreNotee(T + 24 * H));
  check('seulement une heure, rien de personnel', memes([...boite.values()], [String(T)]), [...boite]);
  F.oublierFenetre();
  check('oubliée', !F.fenetreNotee(T));
  boite.set('neo_leo_fenetre', 'abîmé');
  check('abîmée : ignorée', !F.fenetreNotee(T));
  check('panne, fermé ou renvoi vers GHL : jamais GHL', L.choisirFormulaire(null, false, true) === 'suspens' && L.choisirFormulaire(stripe, false, true) === 'suspens' && L.versGhl(true) === 'suspens');
  check('Helcim répond : elle peut continuer, le serveur vérifie', L.choisirFormulaire(helcim, false, true) === 'helcim');

  console.log('la simulation');
  check('jamais en production, même avec la variable', globalThis.fetch === fauxFetch && !(window as any).appendHelcimPayIframe);

  finir();
})();
