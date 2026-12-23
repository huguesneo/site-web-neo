export {};
/*
 * « Ne repaie pas » survit à un rechargement, et un module Helcim bloqué
 * n'ouvre pas une session par clic.
 * Lancer : npx tsx scripts/test-continuite-blocage.ts
 */
process.env.NEXT_PUBLIC_CONTINUITE_API_URL = 'https://api.test/functions/v1';
import { compteur, installerFauxNavigateur, souffler } from './outils/faux-navigateur';

const { check, finir } = compteur();
const nav = installerFauxNavigateur();
const HEURE = 3600_000;

const boite = new Map<string, string>();
const stockage = {
  getItem: (k: string) => boite.get(k) ?? null,
  setItem: (k: string, v: string) => { boite.set(k, v); },
  removeItem: (k: string) => { boite.delete(k); },
};
const w = (globalThis as any).window;
w.sessionStorage = stockage;

let reponse: { statut: number; corps?: unknown } | 'panne' = 'panne';
let pendant: string | null = null;
let lire: () => string | null = () => null;
globalThis.fetch = (async () => {
  pendant = lire(); // ce qu'un rechargement montrerait pendant l'appel
  if (reponse === 'panne') throw new TypeError('Failed to fetch');
  return new Response(JSON.stringify(reponse.corps ?? {}), { status: reponse.statut });
}) as typeof fetch;

(async () => {
  const { verifierFenetre, ouvrirFenetreHelcim } = await import('../lib/helcim/fenetre');
  const B = await import('../lib/continuite/blocage');
  lire = () => B.lireBlocage();

  console.log('module bloqué');
  check('avant toute réponse Helcim : rien n’est chargé ni attendu (Stripe)', (await verifierFenetre()) === null && nav.etat.scriptsAjoutes.length === 0, nav.etat.scriptsAjoutes);
  const ouvrir = () => ouvrirFenetreHelcim({ checkoutToken: 'chk', confirmer: async () => ({ ok: true }), abandonner: async () => ({ paye: false }) });
  for (const panne of ['echec', 'vide'] as const) {
    nav.etat.script = panne;
    const r: any = await ouvrir();
    check(`${panne} : fenêtre pas ouverte, nouvel essai permis`, r.etat === 'annule' && /n’a pas pu s’ouvrir/.test(r.message), r);
    const avant = nav.etat.scriptsAjoutes.length;
    check(`${panne} : le clic suivant vérifie le module AVANT de demander une vente`, (await verifierFenetre()) === r.message && nav.etat.scriptsAjoutes.length === avant + 1);
  }
  nav.etat.script = 'charge';
  check('module revenu : la vente peut être demandée', (await verifierFenetre()) === null && !!w.appendHelcimPayIframe);

  console.log('module bloqué, par achat');
  delete w.appendHelcimPayIframe;
  nav.etat.script = 'echec';
  const payerPour = (pour: string) => B.payerVente({ checkoutToken: 'chk', pour, onAttente: () => {} });
  const essayer = async (faire: () => Promise<unknown>) => { const n = nav.etat.scriptsAjoutes.length; const r = await faire(); return { r: r as any, charges: nav.etat.scriptsAjoutes.length - n }; };
  const ABO = 'abonnement marie@exemple.ca', CARTE = 'carte marie@exemple.ca';
  let e = await essayer(() => payerPour(ABO));
  check('Helcim a répondu pour l’abonnement, module injoignable', e.r.etat === 'annule', e);
  e = await essayer(() => verifierFenetre(CARTE));
  check('l’autre produit (Stripe peut-être) : aucun message, script jamais chargé', e.r === null && e.charges === 0, e);
  e = await essayer(() => verifierFenetre('abonnement autre@exemple.ca'));
  check('le même produit, un autre courriel : pareil', e.r === null && e.charges === 0, e);
  e = await essayer(() => verifierFenetre());
  check('sans achat nommé : pareil', e.r === null && e.charges === 0, e);
  e = await essayer(() => verifierFenetre(ABO));
  check('le même achat : vérifié avant de demander une vente', /n’a pas pu s’ouvrir/.test(e.r) && e.charges === 1, e);
  e = await essayer(() => payerPour(CARTE));
  check('les deux chez Helcim : chacun est retenu', /n’a pas pu s’ouvrir/.test(await verifierFenetre(CARTE) ?? '') && /n’a pas pu s’ouvrir/.test(await verifierFenetre(ABO) ?? ''), e);
  nav.etat.script = 'charge';
  check('module revenu : les deux repartent', (await verifierFenetre(CARTE)) === null && (await verifierFenetre(ABO)) === null);

  console.log('blocage gardé');
  const BRUT = { data: { transactionId: '1' }, hash: 'h' };
  async function jouer(evenement: string, r: typeof reponse) {
    boite.clear(); pendant = null; reponse = r;
    const p = B.payerVente({ checkoutToken: 'chk', onAttente: () => {} });
    await souffler();
    const ouverte = B.lireBlocage();
    nav.envoyer('chk', evenement, BRUT);
    return { issue: (await p) as any, ouverte, pendant, apres: B.lireBlocage() };
  }
  const E = (statut: number) => ({ statut, corps: { erreur: 'erreur_serveur', message: `Texte ${statut}. Ne repaie pas.` } });
  let r = await jouer('SUCCESS', E(502));
  check('fenêtre ouverte, rien de payé : aucun blocage', r.ouverte === null, r);
  check('pendant la confirmation : blocage provisoire', r.pendant === B.EN_SUSPENS && /Ne repaie pas/.test(B.EN_SUSPENS), r);
  check('502 : le message du serveur reste après un rechargement', r.issue.etat === 'erreur' && r.apres === 'Texte 502. Ne repaie pas.', r);
  r = await jouer('SUCCESS', 'panne');
  check('réseau coupé : le message reste', r.issue.etat === 'erreur' && r.apres === r.issue.message, r);
  r = await jouer('SUCCESS', { statut: 200, corps: { ok: true, session_id: 'hlc_1' } });
  check('approuvé : provisoire, puis effacé', r.pendant === B.EN_SUSPENS && r.issue.etat === 'approuve' && r.apres === null && boite.size === 0, r);
  r = await jouer('SUCCESS', E(402));
  check('402 : provisoire, puis effacé', r.pendant === B.EN_SUSPENS && r.issue.etat === 'refuse' && r.apres === null, r);
  r = await jouer('HIDE', { statut: 200, corps: { paye: false } });
  check('fermée : provisoire pendant la vérification, puis effacé', r.pendant === B.EN_SUSPENS && r.issue.etat === 'annule' && r.apres === null, r);
  r = await jouer('HIDE', 'panne');
  check('fermée, on ne sait pas : le message reste', r.issue.etat === 'erreur' && r.apres === r.issue.message, r);

  console.log('durée et contenu');
  const T = 1_800_000_000_000;
  boite.clear(); B.garderBlocage('M', T);
  check('23 h 59 : encore là', B.lireBlocage(T + 24 * HEURE - 60_000) === 'M');
  check('24 h : fini, et effacé', B.lireBlocage(T + 24 * HEURE) === null && boite.size === 0);
  B.garderBlocage('M', T);
  check('rien d’autre que le message et l’heure', JSON.stringify(Object.keys(JSON.parse([...boite.values()][0])).sort()) === '["le","message"]', [...boite.values()]);

  console.log('stockage abîmé ou absent');
  const cle = [...boite.keys()][0];
  for (const v of ['{', 'null', '3', '{}', '{"message":3,"le":1}', '{"message":"","le":1800000000000}', '{"message":"M","le":"x"}']) {
    boite.set(cle, v);
    check(`${v} : ignoré`, B.lireBlocage(T) === null);
  }
  Object.defineProperty(w, 'sessionStorage', { configurable: true, get() { throw new Error('bloqué'); } });
  check('stockage interdit : aucun plantage', B.lireBlocage() === null);
  reponse = E(502);
  const p = B.payerVente({ checkoutToken: 'chk', onAttente: () => {} });
  await souffler(); nav.envoyer('chk', 'SUCCESS', BRUT);
  check('stockage interdit : l’issue reste la même', ((await p) as any).message === 'Texte 502. Ne repaie pas.');

  finir();
})();
