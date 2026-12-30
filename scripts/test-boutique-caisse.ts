export {};
/*
 * Caisse de NEO Hub vue du site : le client (lib/boutique/caisse.ts), la validation
 * d'une carte et d'un code, et « Mes cartes-cadeaux ». Réseau simulé.
 * Lancer : npx tsx scripts/test-boutique-caisse.ts
 */
import { compteur } from './outils/faux-navigateur';
import { ecouterJournal, installerFausseBoutique, requete, VARIABLES } from './outils/fausse-boutique';

Object.assign(process.env, VARIABLES, { BOUTIQUE_CARTES: 'hub' });
const b = installerFausseBoutique();
const journal = ecouterJournal();
const { check, finir } = compteur();
const memes = (a: unknown, x: unknown) => JSON.stringify(a) === JSON.stringify(x);
const N = 'ABCD-1234-EFGH-5678';
const REGLES = { id: 1, code: 'rabais10', discount_type: 'percent', amount: '10' };
const items = [{ product_id: 101, quantity: 1 }, { product_id: 102, quantity: 2 }];

(async () => {
  const c = await import('../lib/boutique/caisse');

  console.log('interrupteur');
  for (const [v, attendu] of [['hub', true], ['wordpress', false], ['', false], ['HUB', false]] as const) {
    process.env.BOUTIQUE_CARTES = v;
    check(`BOUTIQUE_CARTES=« ${v} » → ${attendu}`, c.caisseActive() === attendu);
  }
  delete process.env.BOUTIQUE_CARTES;
  check('absente → non', c.caisseActive() === false);
  process.env.BOUTIQUE_CARTES = 'hub';

  console.log('client de la caisse');
  b.vider(); b.hub.carte_lire = { carte: { numero: N, disponible_cents: 4000, active: true, expiree: false } };
  const r = await c.carteLire(N);
  check('réussite', r.type === 'ok' && r.carte.disponible_cents === 4000, r);
  check('bonne adresse, clé dans l’en-tête', b.entetes[0].url === 'https://hub.test/functions/v1/boutique-caisse' && b.entetes[0].cle === 'cle-du-site', b.entetes);
  check('corps du contrat', memes(b.caisse[0], { op: 'carte_lire', numero: N }), b.caisse);
  b.hub.carte_lire = { ok: false, motif: 'introuvable', erreur: 'Carte introuvable.' };
  check('refus : motif et phrase', memes(await c.carteLire(N), { type: 'refus', motif: 'introuvable', erreur: 'Carte introuvable.' }));
  b.hub.carte_lire = { ok: false, motif: 'pas_en_service' };
  check('caisse pas en service : une panne, pas un refus', (await c.carteLire(N)).type === 'panne');
  b.hub.carte_lire = 'panne';
  check('réseau coupé : panne', (await c.carteLire(N)).type === 'panne');
  b.hub.carte_lire = { carte: null };
  check('réponse incomplète : panne', (await c.carteLire(N)).type === 'panne');
  const vraiFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ ok: false, motif: 'introuvable' }), { status: 500 })) as typeof fetch;
  check('HTTP 500, même avec un corps : panne', (await c.carteLire(N)).type === 'panne');
  globalThis.fetch = (async () => new Response('<html>', { status: 200 })) as typeof fetch;
  check('corps illisible : panne', (await c.carteLire(N)).type === 'panne');
  let delai: AbortSignal | undefined;
  globalThis.fetch = (async (_u: any, i: any) => { delai = i.signal; throw new TypeError('x'); }) as typeof fetch;
  await c.relacher(1);
  check('un délai est posé', delai instanceof AbortSignal);
  globalThis.fetch = vraiFetch;
  const url = process.env.BOUTIQUE_HUB_URL; delete process.env.BOUTIQUE_HUB_URL;
  check('adresse manquante : panne', (await c.carteLire(N)).type === 'panne');
  process.env.BOUTIQUE_HUB_URL = url;
  b.hub.reserver = { carte: { id: '9', numero: N, montant_cents: 20000 } };
  check('réserver plus que le total : réponse impossible, panne', (await c.reserver({ commande: 1, courriel: 'a@b.c', total_cents: 100, carte: N })).type === 'panne');
  b.hub.reserver = { carte: null };
  check('carte demandée mais pas rendue : panne', (await c.reserver({ commande: 1, courriel: 'a@b.c', total_cents: 100, carte: N })).type === 'panne');
  check('code seul : aucune carte, réussite', (await c.reserver({ commande: 1, courriel: 'a@b.c', total_cents: 100, code: 'x' })).type === 'ok');

  console.log('valider une carte');
  const vCarte = await import('../app/api/gift-card/validate/route');
  const carte = async (number: string, rep: any) => { b.vider(); b.hub.carte_lire = rep; const x = await vCarte.POST(requete({ number })); return { s: x.status, j: await x.json() }; };
  const bonne = { numero: N, disponible_cents: 4050, active: true, expiree: false };
  let v = await carte('abcd1234efgh5678', { carte: bonne });
  check('même réponse qu’avant', v.s === 200 && memes(v.j, { number: N, balance: 40.5 }), v);
  check('WordPress n’est pas lu', b.appels.length === 0 && b.caisse[0].numero === N, b.appels);
  v = await carte(N, { ok: false, motif: 'introuvable', erreur: 'x' }); check('introuvable → 404', v.s === 404 && v.j.error === 'Cette carte-cadeau est introuvable ou désactivée.', v);
  v = await carte(N, { carte: { ...bonne, active: false } }); check('désactivée → 404', v.s === 404);
  v = await carte(N, { carte: { ...bonne, expiree: true } }); check('expirée → 409', v.s === 409 && v.j.error.includes('expirée'));
  v = await carte(N, { carte: { ...bonne, disponible_cents: 0 } }); check('vide → 409', v.s === 409 && v.j.error.includes('épuisé'));
  v = await carte(N, 'panne'); check('panne → 502', v.s === 502);

  console.log('valider un code');
  const vCode = await import('../app/api/coupons/validate/route');
  const code = async (rep: any) => { b.vider(); b.hub.code_lire = rep; const x = await vCode.POST(requete({ code: ' RABAIS10 ', items })); return { s: x.status, j: await x.json() }; };
  let k = await code({ code: REGLES, autre_courriel: false, deja_utilise: false });
  check('même réponse qu’avant', k.s === 200 && k.j.code === 'rabais10' && k.j.amount === 10 && Math.abs(k.j.discount_value - 13.323) < 1e-9 && memes(k.j.eligible_line_keys, ['101:0', '102:0']) && k.j.free_shipping === false && k.j.individual_use === false, k);
  check('aucun coupon lu dans WordPress', !b.appels.some((a) => a.chemin.startsWith('/coupons')) && memes(b.caisse, [{ op: 'code_lire', code: 'RABAIS10' }]), b.caisse);
  k = await code({ code: { ...REGLES, minimum_amount: '500' }, autre_courriel: false, deja_utilise: false }); check('règle du code appliquée → 409', k.s === 409 && k.j.error.includes('500.00'), k);
  k = await code({ ok: false, motif: 'introuvable', erreur: 'x' }); check('introuvable → 404', k.s === 404 && k.j.error === 'Code promo invalide ou expiré.');
  k = await code('panne'); check('panne → 502', k.s === 502);

  console.log('Mes cartes-cadeaux');
  const mes = await import('../app/api/account/gift-cards/route');
  const liste = async (rep: any, cliente = true) => { b.vider(); b.cliente = cliente; b.hub.cartes_client = rep; const x = await mes.POST(requete({ accessToken: 'j', courriel: 'voisine@exemple.test' })); return { s: x.status, j: await x.json() }; };
  let l = await liste({ cartes: [{ numero: N, solde_cents: 4050, active: true, expiree: false, expire_le: null, origine: 'reçue', courriel: 'cliente@exemple.test', cree_le: '2026-12-01T00:00:00Z' }] });
  check('même forme qu’avant', memes(l.j, { cards: [{ number: N, balance: 40.5, active: true, expired: false, expirationDate: null, origin: 'reçue', recipientEmail: 'cliente@exemple.test', createDate: '2026-12-01T00:00:00Z' }] }), l);
  check('courriel du jeton, jamais du navigateur', memes(b.caisse, [{ op: 'cartes_client', courriel: 'cliente@exemple.test' }]) && b.appels.length === 0, b.caisse);
  l = await liste('panne'); check('panne → 502', l.s === 502);
  l = await liste({ cartes: [] }, false); check('sans session → 401, le Hub n’est pas dérangé', l.s === 401 && b.caisse.length === 0);

  const dit = journal.lignes.join('\n');
  check('journal : ni numéro, ni courriel, ni clé', dit.length > 0 && !/ABCD|5678|@|cle-du-site/i.test(dit), dit);
  finir();
})();
