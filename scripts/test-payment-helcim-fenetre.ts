export {};
/*
 * La fenêtre Helcim de la BOUTIQUE (`payWithHelcim`) : appels au serveur, textes
 * et issues. Écrit avant l'extraction vers lib/helcim/fenetre.ts, pour prouver
 * qu'elle n'a rien changé. Lancer : npx tsx scripts/test-payment-helcim-fenetre.ts
 */
import { compteur, installerFauxNavigateur, souffler, SCRIPT_HELCIM } from './outils/faux-navigateur';

const { check, finir } = compteur();
const nav = installerFauxNavigateur();

type Reponse = { status?: number; json?: unknown } | 'panne';
let reponses: Record<string, Reponse> = {};
let appels: { url: string; init: any }[] = [];
globalThis.fetch = (async (url: any, init: any) => {
  appels.push({ url: String(url), init });
  const r = reponses[String(url)] ?? { json: {} };
  if (r === 'panne') throw new TypeError('Failed to fetch');
  return new Response(JSON.stringify(r.json ?? {}), { status: r.status ?? 200 });
}) as typeof fetch;

const NE_REPAIE_PAS = 'Ton paiement a été reçu mais n’a pas pu être confirmé. Ne repaie pas : écris-nous à info@neoperformance.ca.';
const REFUSE = 'Paiement refusé : vérifie ta carte ou essaie une autre carte.';
const ANNULE = 'Paiement annulé. Tu peux réessayer quand tu veux.';
const BRUT = { data: { transactionId: '1' }, hash: 'h' };
const memes = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const { payWithHelcim } = await import('../components/checkout/HelcimCheckout');

  async function jouer(r: Record<string, Reponse>, scenario?: () => void | Promise<void>) {
    reponses = { '/api/hcm/initialize': { json: { checkoutToken: 'chk' } }, ...r };
    appels = []; nav.etat.ouvertures = [];
    let confirmations = 0;
    const p = payWithHelcim({ orderId: 9, onConfirming: () => { confirmations++; } });
    await souffler(); await souffler();
    await scenario?.();
    const issue = await p;
    await souffler();
    return { issue, confirmations, chemins: appels.map((a) => a.url), corps: appels.map((a) => JSON.parse(a.init.body)) };
  }

  console.log('chargement du module');
  nav.etat.script = 'echec';
  let r = await jouer({});
  check('module injoignable : texte, sans créer de session', memes(r.issue, { approved: false, error: 'Le module de paiement Helcim n’a pas pu se charger. Vérifie ta connexion, puis réessaie.' }) && r.chemins.length === 0, r);
  nav.etat.script = 'vide';
  r = await jouer({});
  check('module chargé mais absent', memes(r.issue, { approved: false, error: 'Le module de paiement Helcim n’a pas pu se charger. Réessaie.' }), r.issue);
  nav.chargerModule();

  console.log('ouverture');
  r = await jouer({ '/api/hcm/initialize': { status: 409, json: { error: 'Commande déjà payée.' } } });
  check('refus du serveur : son texte', memes(r.issue, { approved: false, error: 'Commande déjà payée.' }) && nav.etat.ouvertures.length === 0, r.issue);
  r = await jouer({ '/api/hcm/initialize': 'panne' });
  check('serveur injoignable', memes(r.issue, { approved: false, error: 'Le paiement n’a pas pu être lancé. Aucun montant n’a été prélevé : réessaie dans un instant.' }), r.issue);

  console.log('SUCCESS');
  r = await jouer({ '/api/hcm/confirm': { json: { approved: true } } }, () => nav.envoyer('chk', 'SUCCESS', JSON.stringify({ data: BRUT })));
  check('approuvé', memes(r.issue, { approved: true }) && r.confirmations === 1, r);
  check('fenêtre ouverte avec le jeton et la sortie permise', memes(nav.etat.ouvertures, [['chk', true]]), nav.etat.ouvertures);
  check('corps envoyés au serveur', memes(r.chemins, ['/api/hcm/initialize', '/api/hcm/confirm']) && memes(r.corps, [{ orderId: 9 }, { orderId: 9, rawDataResponse: BRUT }]), r.corps);
  check('fenêtre retirée, plus d’écouteur', !nav.etat.iframe && nav.ecouteurs() === 0);
  r = await jouer({ '/api/hcm/confirm': { json: { approved: true } } }, () => nav.envoyer('chk', 'SUCCESS', BRUT));
  check('message objet, sans enveloppe', memes(r.corps[1], { orderId: 9, rawDataResponse: BRUT }), r.corps);
  r = await jouer({ '/api/hcm/confirm': { json: { approved: true } } }, () => { nav.envoyer('chk', 'SUCCESS', BRUT); nav.envoyer('chk', 'HIDE'); });
  check('SUCCESS puis HIDE : aucun abandon', memes(r.issue, { approved: true }) && !r.chemins.includes('/api/hcm/abandon'), r);
  r = await jouer({ '/api/hcm/confirm': { status: 422, json: { error: 'Texte du serveur.' } } }, () => nav.envoyer('chk', 'SUCCESS', BRUT));
  check('confirmation refusée : texte du serveur', memes(r.issue, { approved: false, error: 'Texte du serveur.' }), r.issue);
  r = await jouer({ '/api/hcm/confirm': 'panne' }, () => nav.envoyer('chk', 'SUCCESS', BRUT));
  check('confirmation injoignable : ne repaie pas', memes(r.issue, { approved: false, error: NE_REPAIE_PAS }), r.issue);
  r = await jouer({}, () => nav.envoyer('chk', 'SUCCESS', 'pas du JSON'));
  check('réponse illisible : ne repaie pas, sans appel', memes(r.issue, { approved: false, error: NE_REPAIE_PAS }) && r.confirmations === 0 && r.chemins.length === 1, r);

  console.log('HIDE');
  r = await jouer({ '/api/hcm/abandon': { json: { ok: true } } }, () => nav.envoyer('chk', 'HIDE'));
  check('fermée : annulé', memes(r.issue, { approved: false, error: ANNULE }) && memes(r.corps[1], { orderId: 9, checkoutToken: 'chk' }), r);
  r = await jouer({ '/api/hcm/abandon': { json: { ok: true } } }, () => { nav.envoyer('chk', 'ABORTED'); nav.envoyer('chk', 'HIDE'); });
  check('refusée puis fermée : refusé', memes(r.issue, { approved: false, error: REFUSE }), r.issue);
  r = await jouer({ '/api/hcm/abandon': { json: { paid: true } } }, () => nav.envoyer('chk', 'HIDE'));
  check('fermée mais payée : approuvé', memes(r.issue, { approved: true }), r.issue);
  r = await jouer({ '/api/hcm/abandon': 'panne' }, () => nav.envoyer('chk', 'HIDE'));
  check('abandon injoignable : annulé (comportement actuel)', memes(r.issue, { approved: false, error: ANNULE }), r.issue);
  r = await jouer({ '/api/hcm/abandon': { json: { ok: true } } }, () => { nav.envoyer('chk', 'HIDE'); nav.envoyer('chk', 'SUCCESS', BRUT); });
  check('HIDE puis SUCCESS : HIDE décide (comportement actuel)', memes(r.issue, { approved: false, error: ANNULE }) && !r.chemins.includes('/api/hcm/confirm'), r);
  r = await jouer({ '/api/hcm/abandon': { json: { ok: true } } }, () => { nav.envoyer('chk', 'HIDE'); nav.envoyer('chk', 'ABORTED'); });
  check('HIDE puis ABORTED : annulé', memes(r.issue, { approved: false, error: ANNULE }) && r.chemins.length === 2, r);

  console.log('messages étrangers');
  r = await jouer({ '/api/hcm/confirm': { json: { approved: true } } }, async () => {
    nav.envoyer('autre', 'HIDE');
    await souffler();
    check('autre session ignorée', nav.etat.iframe && appels.length === 1);
    nav.envoyer('chk', 'SUCCESS', BRUT, 'https://autre.example');
  });
  check('origine non contrôlée (comportement actuel)', memes(r.issue, { approved: true }), r.issue);
  check('module chargé une seule fois par succès', nav.etat.scriptsAjoutes.every((s) => s === SCRIPT_HELCIM) && nav.etat.scriptsAjoutes.length === 2, nav.etat.scriptsAjoutes);

  finir();
})();
