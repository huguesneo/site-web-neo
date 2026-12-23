export {};
/*
 * NEO Continuité et Suivi à la carte : la suite donnée à chaque réponse du
 * serveur (contrat : docs/continuite-api.md du dépôt de l'app, « Deux
 * processeurs »). Lancer : npx tsx scripts/test-continuite-helcim.ts
 */
process.env.NEXT_PUBLIC_CONTINUITE_API_URL = 'https://api.test/functions/v1';
import { compteur, installerFauxNavigateur, souffler } from './outils/faux-navigateur';

const { check, finir } = compteur();
const memes = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const nav = installerFauxNavigateur();
nav.chargerModule();

type Faux = { statut: number; corps?: unknown; brut?: string } | 'panne';
let reponses: Record<string, Faux> = {};
let appels: { url: string; init: any }[] = [];
globalThis.fetch = (async (url: any, init: any) => {
  appels.push({ url: String(url), init });
  const r = reponses[String(url).split('/').pop()!];
  if (!r || r === 'panne') throw new TypeError('Failed to fetch');
  return new Response(r.brut ?? JSON.stringify(r.corps), { status: r.statut });
}) as typeof fetch;

(async () => {
  const { payer, suiteCheckout, urlMerci } = await import('../lib/helcim/paiement');
  const api = await import('../lib/continuite/api');

  console.log('réponse de la vente');
  check('{ client_secret } : Stripe, inchangé', memes(suiteCheckout({ client_secret: 'cs_x_secret_y' }), { type: 'stripe', clientSecret: 'cs_x_secret_y' }));
  check('simulation locale : Stripe aussi', memes(suiteCheckout({ client_secret: 'mock_cs__a_la_carte' }), { type: 'stripe', clientSecret: 'mock_cs__a_la_carte' }));
  check('Helcim : fenêtre', memes(suiteCheckout({ processeur: 'helcim', checkout_token: 'chk', session_id: 'hlc_1' }), { type: 'helcim', checkoutToken: 'chk', sessionId: 'hlc_1' }));
  check('déjà payé : merci, sans fenêtre', memes(suiteCheckout({ deja_paye: true, session_id: 'hlc_1' }), { type: 'merci', sessionId: 'hlc_1' }));
  check('réponse illisible : rien n’est ouvert', suiteCheckout({} as any) === null && suiteCheckout(null as any) === null && suiteCheckout({ processeur: 'helcim', session_id: 'hlc_1' } as any) === null);
  check('page de remerciement', urlMerci('hlc_1 &') === '/continuite/merci?session_id=hlc_1%20%26', urlMerci('hlc_1 &'));

  console.log('appels existants, inchangés');
  reponses = { 'continuite-checkout-public': { statut: 200, corps: { client_secret: 'cs' } } }; appels = [];
  const corpsVente: any = { price_id: 'p', prenom: 'M' };
  const vente = await api.checkoutPublic(corpsVente);
  check('même adresse, même corps, sans autorisation', memes(vente, { client_secret: 'cs' }) && appels[0].url === 'https://api.test/functions/v1/continuite-checkout-public' && appels[0].init.body === JSON.stringify(corpsVente) && memes(appels[0].init.headers, { 'Content-Type': 'application/json' }), appels);
  reponses = { 'continuite-session?session_id=hlc_1': { statut: 200, corps: { statut: 'complete' } } }; appels = [];
  check('continuite-session accepte hlc_', memes(await api.getSession('hlc_1'), { statut: 'complete' }), appels);

  console.log('la fenêtre et le serveur');
  const BRUT = { data: { transactionId: '1' }, hash: 'h' };
  async function jouer(evenement: string, r: Record<string, Faux>) {
    reponses = r; appels = [];
    const attentes: string[] = [];
    const p = payer({ checkoutToken: 'chk', onAttente: (q) => attentes.push(q) });
    await souffler();
    nav.envoyer('chk', evenement, BRUT);
    const issue: any = await p;
    return { issue, attentes, appels: appels.map((a) => ({ url: a.url, corps: JSON.parse(a.init.body) })) };
  }
  const E = (statut: number, message: string): Faux => ({ statut, corps: { erreur: 'erreur_serveur', message } });
  const confirmer = (r: Faux) => jouer('SUCCESS', { 'paiement-confirmer': r });
  const abandonner = (r: Faux) => jouer('HIDE', { 'paiement-abandonner': r });

  let r = await confirmer({ statut: 200, corps: { ok: true, session_id: 'hlc_1' } });
  check('confirmé', r.issue.etat === 'approuve' && memes(r.attentes, ['confirmation']), r);
  check('corps de paiement-confirmer', memes(r.appels, [{ url: 'https://api.test/functions/v1/paiement-confirmer', corps: { checkout_token: 'chk', reponse: BRUT } }]), r.appels);
  r = await confirmer(E(402, 'Ta carte a été refusée.'));
  check('402 : seul refus qui permet un nouvel essai', memes(r.issue, { etat: 'refuse', message: 'Ta carte a été refusée.' }), r.issue);
  for (const statut of [404, 422, 429, 502, 503]) {
    r = await confirmer(E(statut, `Texte ${statut}. Ne repaie pas.`));
    check(`${statut} : aucun nouvel essai, texte du serveur`, memes(r.issue, { etat: 'erreur', message: `Texte ${statut}. Ne repaie pas.` }), r.issue);
  }
  const nePasRepayer = (i: any) => i.etat === 'erreur' && /ne repaie pas/i.test(i.message) && !/réessa/i.test(i.message);
  for (const [nom, f] of [
    ['400, texte technique', E(400, 'Requête illisible.')], ['405, texte par défaut', E(405, 'Réessayez dans un instant.')],
    ['502 de la passerelle, en HTML', { statut: 502, brut: '<html>' }], ['504 de la passerelle, en JSON', { statut: 504, corps: { code: 'X', message: 'please retry' } }],
    ['200 sans ok', { statut: 200, corps: {} }], ['réseau coupé', 'panne'],
  ] as [string, Faux][]) {
    r = await confirmer(f);
    check(`${nom} : ne repaie pas`, nePasRepayer(r.issue), r.issue);
    r = await abandonner(f);
    check(`${nom}, à la fermeture : ne repaie pas`, nePasRepayer(r.issue), r.issue);
  }

  console.log('fermeture');
  r = await abandonner({ statut: 200, corps: { paye: false } });
  check('pas payé : nouvel essai permis', r.issue.etat === 'annule' && memes(r.attentes, ['verification']) && memes(r.appels[0], { url: 'https://api.test/functions/v1/paiement-abandonner', corps: { checkout_token: 'chk' } }), r);
  r = await abandonner({ statut: 200, corps: { paye: true, session_id: 'hlc_1' } });
  check('payé malgré tout : approuvé', r.issue.etat === 'approuve', r.issue);
  for (const statut of [404, 429, 502]) {
    r = await abandonner(E(statut, `Texte ${statut}. Ne repaie pas.`));
    check(`${statut} : inconnu, texte du serveur, aucun nouvel essai`, memes(r.issue, { etat: 'erreur', message: `Texte ${statut}. Ne repaie pas.` }), r.issue);
  }

  finir();
})();
