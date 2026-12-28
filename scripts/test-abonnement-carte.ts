export {};
/*
 * Page /abonnement/carte : quel texte pour quelle réponse, et le jeton du lien.
 * Lancer : npx tsx scripts/test-abonnement-carte.ts
 */
process.env.NEXT_PUBLIC_CONTINUITE_API_URL = 'https://api.test/functions/v1/';
import { compteur } from './outils/faux-navigateur';

const { check, finir } = compteur();
const memes = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

let reponse: { statut: number; corps?: unknown } | 'panne' = 'panne';
let appels: { url: string; init: any }[] = [];
globalThis.fetch = (async (url: any, init: any) => {
  appels.push({ url: String(url), init });
  if (reponse === 'panne') throw new TypeError('Failed to fetch');
  return new Response(JSON.stringify(reponse.corps ?? {}), { status: reponse.statut });
}) as typeof fetch;

(async () => {
  const L = await import('../lib/abonnement/logique');
  const api = await import('../lib/abonnement/api');
  const { ANNULE, PAS_CONFIRME, REFUSE } = await import('../lib/helcim/fenetre');

  const BASE: import('../lib/abonnement/logique').Abonnement = {
    forfait: 'NEO Continuité · Mensuel', statut: 'actif', carte: { marque: 'Visa', quatre: '4242', expiration: '01/28' },
    montant_du_cents: 0, en_verification: false, annulation: { possible: true, fin: '2026-11-08' }, paiements: [{ date: '2026-10-08', montant_cents: 8508 }],
  };

  console.log('le jeton du lien');
  function page(href: string, garde: string | null = null) {
    const p = { adresse: href, garde, ordre: [] as string[] };
    const jeton = L.prendreJeton({
      href,
      nettoyer: (a) => { p.adresse = a; p.ordre.push('nettoyer'); },
      garder: (j) => { p.garde = j; p.ordre.push('garder'); },
      relire: () => p.garde,
    });
    return { ...p, jeton };
  }
  let p = page('https://www.neoperformance.ca/abonnement/carte?t=SECRET');
  check('lu une fois, retiré de l’adresse, gardé pour l’onglet', p.jeton === 'SECRET' && p.adresse === '/abonnement/carte' && p.garde === 'SECRET', p);
  check('retiré AVANT tout le reste', p.ordre[0] === 'nettoyer', p.ordre);
  p = page('https://www.neoperformance.ca/abonnement/carte?utm_source=ghl&t=SECRET#haut');
  check('les autres paramètres restent, pas le jeton', p.adresse === '/abonnement/carte?utm_source=ghl#haut', p.adresse);
  p = page('https://www.neoperformance.ca/abonnement/carte', 'SECRET');
  check('page rechargée : jeton de l’onglet, adresse intacte', p.jeton === 'SECRET' && p.ordre.length === 0, p);
  p = page('https://www.neoperformance.ca/abonnement/carte?t=NEUF', 'VIEUX');
  check('un nouveau lien remplace l’ancien', p.jeton === 'NEUF' && p.garde === 'NEUF', p);
  p = page('https://www.neoperformance.ca/abonnement/carte?t=', null);
  check('sans jeton : aucun', !p.jeton && p.adresse === '/abonnement/carte', p);
  const bloque = L.prendreJeton({ href: 'https://x.ca/abonnement/carte?t=S', nettoyer: () => {}, garder: () => { throw new Error('bloqué'); }, relire: () => { throw new Error('bloqué'); } });
  check('stockage bloqué : la page marche quand même', bloque === 'S');
  check('stockage bloqué, sans jeton : aucun', L.prendreJeton({ href: 'https://x.ca/a', nettoyer: () => {}, garder: () => {}, relire: () => { throw new Error('bloqué'); } }) === null);

  console.log('les appels');
  reponse = { statut: 200, corps: { ok: true, ...BASE } }; appels = [];
  const lu: any = await api.lireAbonnement('SECRET');
  check('lire', lu.type === 'ok' && lu.abonnement.forfait === BASE.forfait, lu);
  await api.ouvrirNouvelleCarte('SECRET'); await api.annulerAbonnement('SECRET'); await api.accepterOffre('SECRET');
  check('le jeton est dans le corps, jamais dans l’adresse', appels.every((a) => a.url === 'https://api.test/functions/v1/abonnement-carte' && a.init.method === 'POST'), appels.map((a) => a.url));
  check('actions', memes(appels.map((a) => JSON.parse(a.init.body)), ['lire', 'ouvrir', 'annuler', 'accepter_offre'].map((action) => ({ jeton: 'SECRET', action }))), appels);

  console.log('erreurs de lecture');
  const E = (statut: number, message = 'Texte du serveur') => ({ statut, corps: { erreur: 'erreur_serveur', message } });
  check('404 : lien invalide', L.lireEtat(E(404)).type === 'invalide');
  check('400, jeton abîmé : lien invalide', L.lireEtat(E(400)).type === 'invalide');
  check('texte exact du lien invalide', L.LIEN_INVALIDE === 'Ce lien n’est plus valide. Ouvre ton abonnement dans l’app ou écris-nous à info@neoperformance.ca.');
  const textes = [429, 502, 0].map((s) => (L.lireEtat(s ? E(s) : { statut: 0, corps: {} }) as any));
  check('429, 502 et réseau : trois textes à eux', textes.every((t) => t.type === 'erreur' && t.message !== L.LIEN_INVALIDE) && new Set(textes.map((t) => t.message)).size === 3, textes);
  check('200 incomplet : erreur, jamais une page vide', L.lireEtat({ statut: 200, corps: { ok: true } }).type === 'erreur');
  check('ouvrir : jeton de fenêtre', memes(L.lireOuverture({ statut: 200, corps: { processeur: 'helcim', checkout_token: 'chk', session_id: 'hlc_1' } }), { type: 'ok', checkoutToken: 'chk' }));
  check('ouvrir 404 : lien invalide', L.lireOuverture(E(404)).type === 'invalide');
  const o: any = L.lireOuverture(E(502));
  check('ouvrir 502 : rien n’est débité', o.type === 'erreur' && /Rien n’a été débité/.test(o.message), o);

  console.log('avant la fenêtre');
  const avant = (a: Partial<typeof BASE>) => L.avantFenetre({ ...BASE, ...a });
  check('montant dû : annoncé, taxes comprises', /85,08 \$ \(taxes comprises\)/.test(avant({ statut: 'en_retard', montant_du_cents: 8508 }).replace(/\s/g, ' ')), avant({ montant_du_cents: 8508 }));
  check('rien à payer', /Rien ne sera débité/.test(avant({})), avant({}));
  const enVerif = avant({ en_verification: true });
  check('en vérification : pas de nouvelle carte, rien à faire', !L.peutChangerCarte({ ...BASE, en_verification: true }) && L.peutChangerCarte(BASE) && /en cours de vérification/.test(enVerif) && /rien à faire pour le moment/.test(enVerif) && !/débité/.test(enVerif), enVerif);
  check('le montant a changé depuis l’affichage : on ne débite pas sans le dire', L.memeAnnonce(BASE, { ...BASE, montant_du_cents: 8508 }) === false && L.memeAnnonce(BASE, { ...BASE, en_verification: true }) === false && L.memeAnnonce(BASE, { ...BASE, paiements: [] }) === true);

  console.log('après la fenêtre');
  const apres = (debite?: string) => L.apresFenetre({ etat: 'approuve' }, debite as any);
  const PAYE = /(est|a été) pay|paiement est passé/;
  check('rien', apres('rien').ton === 'succes' && !PAYE.test(apres('rien').texte), apres('rien'));
  check('paye', apres('paye').ton === 'succes' && PAYE.test(apres('paye').texte), apres('paye'));
  check('refuse : autre carte', apres('refuse').peutReessayer && /refusé/.test(apres('refuse').texte) && /autre carte/.test(apres('refuse').texte), apres('refuse'));
  check('depassee : texte du contrat', apres('depassee').texte === 'Cette fenêtre a été remplacée par une plus récente. Recharge la page et réessaie.' && apres('depassee').peutReessayer, apres('depassee'));
  for (const d of ['inconnu', 'non_prise', 'valeur_future']) {
    const a = apres(d);
    check(`${d} : en vérification, aucun nouvel essai, jamais « payé »`, !a.peutReessayer && /vérification/.test(a.texte) && !PAYE.test(a.texte) && !/réessaie/i.test(a.texte.replace('Ne réessaie pas', '')), a);
  }
  const ferme = apres(undefined);
  check('retrouvée à la fermeture, sans `debite` : ne prétend ni payé ni gardée', !PAYE.test(ferme.texte) && !/enregistrée/.test(ferme.texte), ferme);
  const f = (etat: any, message: string) => L.apresFenetre({ etat, message });
  check('fermée : rien n’a changé', f('annule', ANNULE).peutReessayer && !/[Pp]aiement/.test(f('annule', ANNULE).texte), f('annule', ANNULE));
  check('refusée', f('refuse', REFUSE).peutReessayer && /refusée/.test(f('refuse', REFUSE).texte), f('refuse', REFUSE));
  check('fenêtre pas ouverte : son texte', f('annule', 'Pas ouverte.').texte === 'Pas ouverte.');
  check('inconnu : texte du serveur, aucun nouvel essai', !f('erreur', 'Ne repaie pas.').peutReessayer && f('erreur', 'Ne repaie pas.').texte === 'Ne repaie pas.');

  const coupe = f('erreur', PAS_CONFIRME);
  check('réseau coupé après la carte : aucun paiement affirmé, aucun nouvel essai', !coupe.peutReessayer && !/paiement/i.test(coupe.texte) && /Ne recommence pas/.test(coupe.texte), coupe);

  console.log('annulation');
  const J = '2026-10-20';
  const avis = (a: Partial<typeof BASE>) => L.avisAnnulation({ ...BASE, ...a }, J);
  check('à venir : date de fin et accès jusque-là', /8 novembre 2026/.test(avis({})) && /accès jusque-là/.test(avis({})), avis({}));
  const susp = avis({ statut: 'suspendu', montant_du_cents: 8508, annulation: { possible: true, fin: J } });
  check('suspendu : tout de suite, période impayée effacée', /tout de suite/.test(susp) && /ne te sera pas facturé/.test(susp) && !/accès jusque-là/.test(susp), susp);
  const choix = (a: Partial<typeof BASE>) => L.choixAnnulation({ ...BASE, ...a }).type;
  const engagee = { annulation: { possible: false, fin: null } };
  check('active ou en essai, engagée ou non : dans l’app', ['actif', 'essai'].every((statut) => choix({ statut }) === 'app' && choix({ statut, ...engagee }) === 'app'));
  check('en retard ou suspendue : elle annule ici', ['en_retard', 'suspendu'].every((statut) => choix({ statut, annulation: { possible: true, fin: J } }) === 'possible'));
  check('l’app s’ouvre sur le geste', L.lienApp('annuler') === 'https://app.neoperformance.ca/?tab=abonnement&geste=annuler' && L.lienApp('changer').endsWith('geste=changer'));
  check('déjà programmée : date', memes(L.choixAnnulation({ ...BASE, annulation: { possible: false, fin: '2026-11-08' } }), { type: 'programmee', texte: 'Ton annulation est faite : ton abonnement se termine le 8 novembre 2026. Rien ne sera débité à partir de cette date.' }), L.choixAnnulation({ ...BASE, annulation: { possible: false, fin: '2026-11-08' } }));
  const eng: any = L.choixAnnulation({ ...BASE, statut: 'en_retard', annulation: { possible: false, fin: null } });
  check('en retard et engagée : pas de bouton, une explication', eng.type === 'impossible' && /engagement/.test(eng.texte), eng);
  const ver: any = L.choixAnnulation({ ...BASE, en_verification: true, annulation: { possible: false, fin: null } });
  check('en vérification : la vraie raison', ver.type === 'impossible' && /vérification/.test(ver.texte) && !/engagement/.test(ver.texte), ver);
  check('annuler 200', L.lireAnnulation({ statut: 200, corps: { ok: true } }).type === 'ok');
  check('409 : texte du serveur', memes(L.lireAnnulation(E(409, 'Ton engagement est encore en cours.')), { type: 'refus', message: 'Ton engagement est encore en cours.' }));
  check('404 : lien invalide', L.lireAnnulation(E(404)).type === 'invalide');
  const an: any = [502, 429, 0].map((s) => L.lireAnnulation(s ? E(s) : { statut: 0, corps: {} }));
  check('502, 429, réseau : ne dit ni annulé ni pas annulé, on peut réessayer', an.every((x: any) => x.type === 'erreur' && /pas pu confirmer/.test(x.message) && /réessa/i.test(x.message)), an);

  console.log('Léo');
  const LEO: typeof BASE = {
    ...BASE, forfait: 'Léo', produit: 'leo', annulation: { possible: true, fin: '2027-01-28' },
    prochain_paiement: { date: '2027-01-28', montant_cents: 3448 }, offre_50: { disponible: true, date: '2027-01-28', montant_cents: 1724 },
  };
  const { produit: _p, prochain_paiement: _pp, offre_50: _o, ...ANCIEN } = LEO;
  check('reconnu par `produit`, sinon par le forfait (ancien serveur)', L.estLeo(LEO) && L.estLeo(ANCIEN) && !L.estLeo(BASE) && !L.estLeo({ ...BASE, produit: 'continuite' }) && L.estLeo({ ...LEO, forfait: 'Léo · Mensuel' }));
  const situations = ['essai', 'actif', 'en_retard', 'suspendu', 'statut_du_futur'].flatMap((statut) =>
    [true, false].flatMap((en_verification) =>
      [{ possible: true, fin: '2027-01-28' }, { possible: true, fin: null }, { possible: false, fin: '2027-01-28' }, { possible: false, fin: null }].map((annulation) => ({ statut, en_verification, annulation }))));
  check('JAMAIS vers l’app, dans aucun statut (l’app renvoie ici : une boucle)', situations.every((s) => L.choixAnnulation({ ...LEO, ...s }).type !== 'app' && L.choixAnnulation({ ...ANCIEN, ...s }).type !== 'app'));
  check('dès que le serveur le permet, elle annule ici', situations.filter((s) => s.annulation.possible).every((s) => L.choixAnnulation({ ...LEO, ...s }).type === 'possible'));
  check('déjà programmée : la date', L.choixAnnulation({ ...LEO, annulation: { possible: false, fin: '2027-01-28' } }).type === 'programmee');
  const leoNon: any = L.choixAnnulation({ ...LEO, annulation: { possible: false, fin: null } });
  check('impossible : aucun mot d’un engagement, Léo n’en a pas', leoNon.type === 'impossible' && !/engagement/.test(leoNon.texte) && /info@neoperformance\.ca/.test(leoNon.texte), leoNon);
  const aVide = { ...BASE, prochain_paiement: LEO.prochain_paiement, offre_50: LEO.offre_50, produit: 'continuite' };
  check('NEO Continuité : ni prochain paiement, ni offre, même si le serveur les donne', L.prochainPaiement(aVide) === null && L.offre50(aVide) === null);

  check('prochain paiement : la date et le montant', memes(L.prochainPaiement(LEO), { date: '2027-01-28', montant_cents: 3448 }));
  check('prochain paiement absent, nul ou abîmé : rien', [undefined, null, {}, { date: null, montant_cents: 3448 }, { date: '2027-01-28', montant_cents: '3448' }].every((x) => L.prochainPaiement({ ...LEO, prochain_paiement: x as any }) === null));
  check('annulation programmée : ce que dit le serveur, sans rien cacher', L.prochainPaiement({ ...LEO, annulation: { possible: false, fin: '2027-01-28' }, prochain_paiement: null }) === null && !!L.prochainPaiement({ ...LEO, annulation: { possible: false, fin: '2027-01-28' } }));

  check('offre : la date et le montant', memes(L.offre50(LEO), { date: '2027-01-28', montant_cents: 1724 }));
  check('offre absente, prise, ou sans date ni montant : rien', [undefined, null, {}, { disponible: false, date: '2027-01-28', montant_cents: 1724 }, { disponible: true, date: null, montant_cents: 1724 }, { disponible: true, date: '2027-01-28', montant_cents: null }, { disponible: true, date: '2027-01-28', montant_cents: 0 }].every((x) => L.offre50({ ...LEO, offre_50: x as any }) === null));
  check('offre : seulement si elle peut annuler', L.offre50({ ...LEO, annulation: { possible: false, fin: null } }) === null);
  const propose = L.texteOffre(LEO, L.offre50(LEO)!).replace(/\s/g, ' ');
  check('texte : la date, le montant, le prix habituel', /28 janvier 2027/.test(propose) && /17,24 \$/.test(propose) && /au lieu de 34,48 \$/.test(propose) && /taxes comprises/.test(propose), propose);
  const sansPrix = L.texteOffre({ ...LEO, prochain_paiement: null }, L.offre50(LEO)!);
  check('sans le prix habituel : aucun « au lieu de »', !/au lieu de/.test(sansPrix) && /17,24/.test(sansPrix), sansPrix);
  const pris = L.texteOffreAcceptee({ date: '2027-01-28', montant_cents: 1724 }).replace(/\s/g, ' ');
  check('acceptée : une phrase, la date et le montant', /28 janvier 2027/.test(pris) && /17,24 \$/.test(pris) && (pris.match(/[.!?](\s|$)/g) ?? []).length === 1, pris);

  check('accepter 200', L.lireOffreAcceptee({ statut: 200, corps: { ok: true } }).type === 'ok');
  check('accepter 409 : texte du serveur', memes(L.lireOffreAcceptee(E(409, 'Déjà utilisée.')), { type: 'refus', message: 'Déjà utilisée.' }));
  check('accepter 404 : lien invalide', L.lireOffreAcceptee(E(404)).type === 'invalide');
  const perdue: any[] = [502, 429, 0].map((s) => L.lireOffreAcceptee(s ? E(s) : { statut: 0, corps: {} }));
  check('réponse perdue : ne dit ni accepté ni refusé, on peut réessayer', perdue.every((x) => x.type === 'erreur' && /pas pu confirmer/.test(x.message) && /réessa/i.test(x.message)), perdue);
  const leoAvis = L.avisAnnulation(LEO, '2026-12-28');
  check('annuler Léo : date de fin, accès jusque-là', /28 janvier 2027/.test(leoAvis) && /accès jusque-là/.test(leoAvis), leoAvis);

  console.log('affichage');
  check('carte complète', L.texteCarte(BASE.carte) === 'Visa se terminant par 4242, expire 01/28', L.texteCarte(BASE.carte));
  check('carte sans marque', L.texteCarte({ marque: null, quatre: '4242', expiration: null }) === 'Carte se terminant par 4242');
  check('carte sans chiffres', L.texteCarte({ marque: null, quatre: null, expiration: null }) === 'Carte enregistrée');
  check('aucune carte', L.texteCarte(null) === 'Aucune carte enregistrée');
  check('statuts', memes(['essai', 'actif', 'en_retard', 'suspendu', 'nouveau'].map(L.texteStatut), ['Premier paiement à venir', 'Actif', 'Paiement en retard', 'Suspendu', null]));
  const tous = [...['rien', 'paye', 'refuse', 'depassee', 'inconnu', undefined].map((d) => apres(d).texte), ...textes.map((t) => t.message), L.LIEN_INVALIDE, susp, avis({}), avant({}), eng.texte, ver.texte, ...an.map((x: any) => x.message), leoNon.texte, propose, sansPrix, pris, ...perdue.map((x) => x.message)];
  check('ni Helcim, ni Stripe, ni tiret cadratin, ni vouvoiement', tous.every((t) => !/helcim|stripe|—|\bvous\b|\bvotre\b/i.test(t)), tous);

  console.log('double-clic sur « Non merci »');
  check('le deuxième clic ne confirme pas, un vrai choix oui', L.tropTot(1000, 1250) && !L.tropTot(1000, 1700) && !L.tropTot(0));

  finir();
})();
