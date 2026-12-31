export {};
/*
 * Commandes créées et payées dans NEO Hub (BOUTIQUE_COMMANDES), du panier à la confirmation.
 * WooCommerce, le Hub, Helcim et la session sont simulés.
 * Lancer : npx tsx scripts/test-boutique-commandes-hub.ts
 */
import { createHash, createHmac } from 'node:crypto';
import { compteur } from './outils/faux-navigateur';
import { ecouterJournal, installerFausseBoutique, requete, VARIABLES } from './outils/fausse-boutique';

Object.assign(process.env, VARIABLES, { BOUTIQUE_CARTES: 'hub', HELCIM_WEBHOOK_VERIFIER_TOKEN: Buffer.from('cle-test').toString('base64') });
const b = installerFausseBoutique();
const journal = ecouterJournal();
const { check, finir } = compteur();
const memes = (a: unknown, x: unknown) => JSON.stringify(a) === JSON.stringify(x);
const CARTE = 'ABCD-1234-EFGH-5678';
const DEVIS = { sous_total_cents: 13320, rabais: { code: 0, client: 0, carte: 0 }, livraison_cents: 0, taxes: { TPS: 666, TVQ: 1329 }, total_cents: 15315, code: null, carte_cents: 0, a_payer_cents: 15315 };
const CREEE = { commande: 10007, total_cents: 15315, carte_cents: 0, a_payer_cents: 15315, rabais_cents: 0, client: false };
const CLIENT = { prenom: 'Hélène', nom: 'Côté', courriel: 'cliente@exemple.test', telephone: '418-555-0100', adresse: { rue: '1 rue A', rue2: null, ville: 'Québec', province: 'QC', code_postal: 'G1A 1A1', pays: 'CA' } };
const refus = (motif: string, statut: number, erreur: string, plus = {}) => ({ ok: false, motif, statut, erreur, ...plus });
const reglage = (v?: string, essai?: string) => {
  if (v === undefined) delete process.env.BOUTIQUE_COMMANDES; else process.env.BOUTIQUE_COMMANDES = v;
  if (essai === undefined) delete process.env.BOUTIQUE_COMMANDES_ESSAI; else process.env.BOUTIQUE_COMMANDES_ESSAI = essai;
};
const wooEcrit = () => b.appels.some((a) => a.chemin.startsWith('/orders'));

(async () => {
  const h = await import('../lib/helcim/server');
  const creerRoute = await import('../app/api/checkout/create-order/route');
  const devisRoute = await import('../app/api/checkout/devis/route');
  const provider = await import('../app/api/checkout/provider/route');
  const gratuite = await import('../app/api/checkout/complete-free-order/route');
  const init = await import('../app/api/hcm/initialize/route');
  const confirm = await import('../app/api/hcm/confirm/route');
  const { preuveCommande } = await import('../lib/boutique/commandes');
  const PREUVE = preuveCommande(10007);
  const abandon = await import('../app/api/hcm/abandon/route');
  const webhook = await import('../app/api/hcm/webhook/route');
  const comptes = await import('../app/api/account/orders/route');
  const lire = async (r: Response) => ({ s: r.status, j: await r.json() });

  const demande = {
    items: [{ product_id: 101, quantity: 1, price: 0.01 }, { product_id: 102, variation_id: 81, quantity: 2 }],
    billing: { email: 'Cliente@exemple.test', first_name: 'Hélène', last_name: 'Côté', phone: '418-555-0100', address_1: '1 rue A', city: 'Québec', state: 'QC', postcode: 'G1A 1A1', country: 'CA' },
    shipping: {}, customer_note: 'Merci', couponCode: null, giftCardNumber: null, pickup: false, totalVuCents: 15315,
  };
  const creer = async (corps: object = {}, prep: () => void = () => {}) => {
    b.vider(); b.hub.creer = CREEE; b.hub.devis = DEVIS; prep();
    return lire(await creerRoute.POST(requete({ ...demande, ...corps })));
  };

  console.log('interrupteur');
  reglage();
  let r = await creer();
  check('fermé : WordPress, comme avant', r.s === 200 && wooEcrit() && !b.ops().includes('creer'), r);
  reglage('essai', 'autre@exemple.test, CLIENTE@exemple.test');
  r = await creer();
  check('essai : une adresse de la liste passe par le Hub', r.s === 200 && b.ops().join() === 'creer' && b.appels.length === 0, [r, b.appels]);
  r = await creer({ billing: { ...demande.billing, email: 'x@exemple.test' } });
  check('essai : les autres restent sur WordPress', wooEcrit() && !b.ops().includes('creer'));
  reglage('essai');
  await creer();
  check('essai sans liste : personne', !b.ops().includes('creer'));
  reglage('hub');
  process.env.PAYMENT_PROVIDER = 'moneris';
  await creer();
  check('seulement avec Helcim', !b.ops().includes('creer'));
  process.env.PAYMENT_PROVIDER = 'helcim';
  check('la page sait s’il faut demander un prix', (await lire(await provider.GET())).j.devis === true);
  reglage();
  check('fermé : la page garde son estimation', (await lire(await provider.GET())).j.devis === false);

  console.log('création');
  reglage('hub');
  r = await creer({ couponCode: 'neo10', giftCardNumber: CARTE }, () => { b.hub.creer = { ...CREEE, carte_cents: 5315, a_payer_cents: 10000, rabais_cents: 500 }; });
  check('le Hub reçoit des numéros et des quantités, aucun prix', memes(b.caisse[0], {
    op: 'creer', panier: [{ produit: 101, quantite: 1 }, { produit: 102, variante: 81, quantite: 2 }], mode: 'livraison', province: 'QC', client: false, courriel: 'Cliente@exemple.test', code: 'neo10', carte: CARTE,
    prenom: 'Hélène', nom: 'Côté', telephone: '418-555-0100', adresse: { rue: '1 rue A', ville: 'Québec', province: 'QC', code_postal: 'G1A 1A1', pays: 'CA' }, note: 'Merci', total_vu_cents: 15315,
  }), b.caisse[0]);
  check('la clé part dans l’en-tête, vers boutique-commandes', b.entetes[0].url === 'https://hub.test/functions/v1/boutique-commandes' && b.entetes[0].cle === 'cle-du-site', b.entetes[0]);
  check('même réponse qu’avant pour la page', memes(r.j, { orderId: 10007, total: 100, discountTotal: 5, giftCardApplied: 53.15, isClient: false, preuve: PREUVE }), r.j);
  await creer({ pickup: true, accessToken: 'jeton' }, () => { b.cliente = true; });
  check('cueillette, et compte vérifié par le site', b.caisse[0].mode === 'cueillette' && b.caisse[0].client === true);
  await creer({ client: true, isClient: true });
  check('le navigateur ne peut pas se dire client', b.caisse[0].client === false);
  r = await creer({}, () => { b.hub.creer = refus('total_change', 409, 'Le prix vient de changer.', { devis: { ...DEVIS, total_cents: 16000, a_payer_cents: 16000 } }); });
  check('total changé : le nouveau prix revient à la page', r.s === 409 && r.j.devis.total_cents === 16000 && r.j.error === 'Le prix vient de changer.' && b.ops().length === 1, r);
  r = await creer({}, () => { b.hub.creer = refus('rupture', 409, 'En rupture.'); });
  check('refus : la phrase du Hub, jamais WordPress', r.s === 409 && r.j.error === 'En rupture.' && b.appels.length === 0, r);
  r = await creer({}, () => { b.hub.creer = refus('invalide', 400, 'Vérifie ton code postal.'); });
  check('champ à corriger : la phrase, pas « erreur de notre côté »', r.s === 400 && r.j.error === 'Vérifie ton code postal.', r);
  r = await creer({}, () => { b.hub.creer = 'panne'; });
  check('panne : une seule demande, jamais WordPress', r.s === 502 && b.ops().length === 1 && b.appels.length === 0, r);
  r = await creer({}, () => { b.hub.creer = { ...CREEE, a_payer_cents: null }; });
  check('réponse incomplète : une panne', r.s === 502, r);
  r = await creer({ items: [] });
  check('panier vide : rien n’est demandé', r.s === 400 && b.caisse.length === 0);

  console.log('prix avant de payer');
  const devis = async (corps: object = {}, prep: () => void = () => {}) => { b.vider(); b.hub.devis = DEVIS; prep(); return lire(await devisRoute.POST(requete({ ...demande, ...corps }))); };
  r = await devis();
  check('le prix du Hub', r.s === 200 && r.j.devis.total_cents === 15315 && r.j.devis.taxes.TVQ === 1329 && b.caisse[0].op === 'devis' && !('adresse' in b.caisse[0]) && !('total_vu_cents' in b.caisse[0]), [r, b.caisse]);
  await devis({ billing: { state: 'ON', email: 'pas fini' } });
  check('sans courriel complet : prix quand même', b.caisse[0].province === 'ON' && !('courriel' in b.caisse[0]), b.caisse[0]);
  r = await devis({}, () => { b.hub.devis = refus('province', 400, 'On ne livre pas encore.'); });
  check('refus : la phrase', r.s === 200 && r.j.devis === null && r.j.erreur === 'On ne livre pas encore.', r);
  r = await devis({}, () => { b.hub.devis = 'panne'; });
  check('panne : la page garde son estimation', r.s === 200 && r.j.devis === null && !r.j.erreur, r);
  reglage('essai', 'autre@exemple.test');
  r = await devis();
  check('essai : rien pour les autres', r.j.devis === null && b.caisse.length === 0);
  reglage('hub');

  console.log('ouverture du paiement');
  let sessions: any[] = []; let erreursInit: Error[] = []; let tx: any = {}; let txErreur: Error | null = null;
  h.setHelcimForTests({
    initialize: async (c) => { sessions.push(c); const e = erreursInit.shift(); if (e) throw e; return { checkoutToken: 'chk_1', secretToken: 'SECRET-XYZ' }; },
    getCardTransaction: async () => { if (txErreur) throw txErreur; return tx; },
  });
  // L'interrupteur refermé ne change rien : une commande du Hub se finit dans le Hub.
  reglage();
  const ouvrir = async (prep: () => void = () => {}) => { b.vider(); sessions = []; erreursInit = []; b.hub.ouvrir = { montant_cents: 15315, client: CLIENT }; prep(); return lire(await init.POST(requete({ orderId: 10007, preuve: PREUVE }))); };
  r = await ouvrir();
  check('montant du Hub, facture NEO-10007', r.s === 200 && sessions[0].amount === 153.15 && sessions[0].invoiceRequest.invoiceNumber === 'NEO-10007' && memes(r.j, { checkoutToken: 'chk_1', amountCents: 15315 }), [r, sessions]);
  check('adresse déjà remplie', sessions[0].customerRequest?.billingAddress.street1 === '1 rue A' && sessions[0].customerRequest.billingAddress.postalCode === 'G1A 1A1' && sessions[0].customerRequest.customerCode === 'NEO-C10007', sessions[0].customerRequest);
  check('le secret est gardé dans le Hub, jamais rendu', memes(b.caisse[1], { op: 'session', commande: 10007, jeton: 'chk_1', secret: 'SECRET-XYZ' }) && !JSON.stringify(r.j).includes('SECRET') && b.appels.length === 0);
  r = await ouvrir(() => { erreursInit = [new h.HelcimError(400, 'adresse')]; });
  check('adresse refusée par Helcim : ouverte sans', r.s === 200 && sessions.length === 2 && !sessions[1].customerRequest);
  r = await ouvrir(() => { erreursInit = [new h.HelcimError(500, 'x')]; });
  check('Helcim en panne : la commande est libérée', r.s === 502 && b.ops().join() === 'ouvrir,annuler' && !('jeton' in b.caisse[1]), [r, b.ops()]);
  r = await ouvrir(() => { b.hub.session = refus('annulee', 409, 'Annulée.'); });
  check('commande annulée entre-temps : la fenêtre ne s’ouvre pas', r.s === 409 && !r.j.checkoutToken, r);
  r = await ouvrir(() => { b.hub.session = 'panne'; });
  check('secret pas gardé : la fenêtre ne s’ouvre pas', r.s === 502 && !r.j.checkoutToken, r);
  check('le secret a peut-être été gardé : libérée avec son jeton', memes(b.caisse[2], { op: 'annuler', commande: 10007, jeton: 'chk_1' }), b.caisse);
  r = await ouvrir(() => { b.hub.ouvrir = refus('sous_minimum', 400, 'Moins de 0,50 $.'); });
  check('refus du Hub : rien chez Helcim', r.s === 400 && r.j.error === 'Moins de 0,50 $.' && r.j.code === 'sous_minimum' && sessions.length === 0, r);
  r = await ouvrir(() => { b.hub.ouvrir = 'panne'; });
  check('Hub en panne : rien chez Helcim', r.s === 502 && sessions.length === 0);
  check('réponse perdue à l’ouverture : la carte et le code sont libérés', b.ops().join() === 'ouvrir,annuler', b.ops());
  for (const preuve of [undefined, 'x', preuveCommande(10008)]) {
    b.vider(); b.hub.ouvrir = { montant_cents: 15315, client: CLIENT }; sessions = [];
    r = await lire(await init.POST(requete({ orderId: 10007, preuve })));
    const g = await lire(await gratuite.POST(requete({ orderId: 10007, preuve })));
    check(`sans la bonne preuve (${preuve ? 'fausse' : 'absente'}) : rien ne s’ouvre`, r.s === 404 && g.s === 404 && b.caisse.length === 0 && sessions.length === 0, [r, g]);
  }

  console.log('confirmation');
  const reponse = (plus: any = {}) => ({ transactionId: '777', status: 'APPROVED', type: 'purchase', amount: '153.15', currency: 'CAD', approvalCode: 'T3', cardHolderName: 'Hélène Côté', invoiceNumber: 'NEO-10007', ...plus });
  const signer = (d: unknown) => createHash('sha256').update(h.asciiJson(d) + 'SECRET-XYZ').digest('hex');
  const payer = async (d: any = reponse(), hash = signer(d), prep: () => void = () => {}) => {
    b.vider(); tx = d; txErreur = null; b.hub.paiement = { etat: 'attente', attendu_cents: 15315, secret: 'SECRET-XYZ' }; b.hub.confirmer = { deja: false }; prep();
    return lire(await confirm.POST(requete({ orderId: 10007, rawDataResponse: { data: d, hash } })));
  };
  r = await payer();
  check('payée', r.s === 200 && r.j.approved === true && memes(b.caisse[1], { op: 'confirmer', commande: 10007, montant_cents: 15315, transaction: '777', paiement: 'Helcim' }) && b.appels.length === 0, [r, b.caisse]);
  r = await payer(reponse(), 'mauvais');
  check('signature différente : relue chez Helcim, acceptée par la facture', r.j.approved === true);
  r = await payer(reponse({ invoiceNumber: 'NEO-9' }), 'mauvais');
  check('relue, mais la facture d’une autre commande : refusée', r.s === 400 && r.j.approved === false && !b.ops().includes('confirmer'), r);
  r = await payer(reponse({ amount: '1.00' }));
  check('mauvais montant : le Hub tranche et avertit Hugues', b.caisse[1]?.montant_cents === 100, b.caisse);
  r = await payer(reponse({ amount: '1.00' }), undefined, () => { b.hub.confirmer = refus('montant_different', 400, 'Ce paiement ne correspond pas.'); });
  check('mauvais montant : refusée', r.s === 400 && r.j.approved === false && r.j.error === 'Ce paiement ne correspond pas.', r);
  for (const [nom, plus] of [['refusée', { status: 'DECLINED' }], ['un remboursement', { type: 'refund' }], ['en dollars américains', { currency: 'USD' }]] as const) {
    r = await payer(reponse(plus));
    check(`transaction ${nom} : jamais confirmée`, r.s === 400 && r.j.approved === false && !b.ops().includes('confirmer'), r);
  }
  r = await payer(undefined, undefined, () => { b.hub.paiement = { etat: 'payee', attendu_cents: 15315, secret: null }; });
  check('déjà payée : succès, rien de plus', r.j.approved === true && b.ops().join() === 'paiement');
  let essais = 0;
  r = await payer(undefined, undefined, () => { essais = 0; b.hub.confirmer = () => (essais++ ? { deja: true } : 'panne'); });
  check('réponse perdue : redemandée une fois, succès', r.j.approved === true && essais === 2, [r, essais]);
  r = await payer(undefined, undefined, () => { b.hub.confirmer = 'panne'; });
  check('Hub en panne après le paiement : ne pas repayer', r.s === 502 && r.j.approved === false && /avant de réessayer/.test(r.j.error), r);
  r = await payer(undefined, undefined, () => { b.hub.paiement = refus('commande_introuvable', 404, 'Commande introuvable.'); });
  check('commande inconnue', r.s === 404 && r.j.approved === false);

  console.log('fenêtre fermée');
  const fermer = async (rendu: any) => { b.vider(); b.hub.annuler = rendu; return lire(await abandon.POST(requete({ orderId: 10007, checkoutToken: 'chk_1' }))); };
  r = await fermer({ annulee: true, payee: false });
  check('annulée avec le jeton de la fenêtre', r.j.cancelled === true && memes(b.caisse[0], { op: 'annuler', commande: 10007, jeton: 'chk_1' }), [r, b.caisse]);
  r = await fermer({ annulee: false, payee: true });
  check('déjà payée : succès', memes(r.j, { cancelled: false, paid: true }), r.j);
  r = await fermer('panne');
  check('panne : on ne dit pas « annulée »', r.j.cancelled === false && !r.j.paid);
  b.vider();
  r = await lire(await abandon.POST(requete({ orderId: 10007 })));
  check('sans jeton : rien n’est annulé', r.j.cancelled === false && b.caisse.length === 0, b.caisse);

  console.log('webhook');
  const prevenir = async (d: any = reponse(), prep: () => void = () => {}) => {
    b.vider(); tx = d; txErreur = null; b.hub.confirmer = { deja: false }; prep();
    const corps = JSON.stringify({ id: '777', type: 'cardTransaction' });
    const signature = 'v1,' + createHmac('sha256', Buffer.from('cle-test')).update(`m1.t1.${corps}`).digest('base64');
    return lire(await webhook.POST(new Request('https://site.test/api', { method: 'POST', body: corps, headers: { 'webhook-id': 'm1', 'webhook-timestamp': 't1', 'webhook-signature': signature } }) as any));
  };
  r = await prevenir();
  check('confirme dans le Hub', r.s === 200 && memes(b.caisse, [{ op: 'confirmer', commande: 10007, montant_cents: 15315, transaction: '777', paiement: 'Helcim' }]) && b.appels.length === 0, b.caisse);
  r = await prevenir(undefined, () => { b.hub.confirmer = 'panne'; });
  check('panne : Helcim réessaiera', r.s === 500);
  r = await prevenir(undefined, () => { b.hub.confirmer = refus('montant_different', 400, 'x'); });
  check('refus : rien à réessayer', r.s === 200 && r.j.ignored === true);
  r = await prevenir(reponse({ currency: 'USD' }));
  check('autre devise : ignorée', b.caisse.length === 0);

  console.log('carte-cadeau qui paie tout');
  const finirGratuite = async (rendu: any) => { b.vider(); b.hub.confirmer = rendu; return lire(await gratuite.POST(requete({ orderId: 10007, preuve: PREUVE }))); };
  r = await finirGratuite({ deja: false });
  check('confirmée sans Helcim', r.j.approved === true && memes(b.caisse, [{ op: 'confirmer', commande: 10007, montant_cents: 0, paiement: 'Carte-cadeau ou code' }]) && b.appels.length === 0, b.caisse);
  r = await finirGratuite(refus('pas_couverte', 400, 'Pas couverte.'));
  check('pas couverte : refusée', r.s === 400 && r.j.error === 'Pas couverte.');
  r = await finirGratuite('panne');
  check('panne : à redemander', r.s === 502);

  for (const k of ['WC_URL', 'WC_KEY', 'WC_SECRET']) delete process.env[k];
  r = await ouvrir();
  check('WordPress débranché : on peut encore payer', r.s === 200, r);
  Object.assign(process.env, VARIABLES);

  console.log('numéros');
  b.vider(); b.poser({ id: 9999, payment_method: 'helcim', total: '20.00' });
  await init.POST(requete({ orderId: 9999 }));
  check('sous 10000 : WordPress', b.appels.length > 0 && b.caisse.length === 0);
  b.vider();
  for (const orderId of ['10007abc', '1e5', -10007, 10007.5]) await init.POST(requete({ orderId }));
  check('numéro bizarre : jamais le Hub', b.caisse.length === 0, b.caisse);

  console.log('mes commandes');
  const mes = async (prep: () => void = () => {}) => {
    b.vider(); b.cliente = true;
    b.poser({ id: 8000, number: '8000', status: 'completed', date_created: '2026-12-01T10:00:00', billing: { email: 'cliente@exemple.test' } });
    b.poser({ id: 9001, number: '9001', status: 'processing', date_created: '2027-01-05T10:00:00', billing: { email: 'cliente@exemple.test' }, meta_data: [{ key: '_neo_pont', value: '10007' }] });
    b.hub.commandes_client = { commandes: [{ numero: 10007, etat: 'terminee', creee_le: '2027-01-05T15:00:00Z', total_cents: 15315, livraison_cents: 1500, rabais_cents: 500, suivi: { transporteur: 'Purolator', numero: 'P1' }, lignes: [{ rang: 1, produit: 101, variante: null, nom: 'Magnésium', quantite: 2, net_cents: 6666 }] }] };
    prep();
    return lire(await comptes.POST(requete({ accessToken: 'jeton' })));
  };
  reglage('hub');
  r = await mes();
  check('les deux ensemble, sans la copie faite pour ClickShip', memes(r.j.orders.map((o: any) => o.number), ['10007', '8000']), r.j);
  check('même forme pour la page', memes({ ...r.j.orders[0], items: r.j.orders[0].items.map((i: any) => [i.name, i.quantity, i.total]) }, { id: 10007, number: '10007', status: 'completed', dateCreated: '2027-01-05T15:00:00Z', total: 153.15, currency: 'CAD', discountTotal: 5, shippingTotal: 15, tracking: { provider: 'Purolator', number: 'P1' }, items: [['Magnésium', 2, 66.66]] }), r.j.orders[0]);
  check('cherchées avec le courriel du compte', memes(b.caisse[0], { op: 'commandes_client', courriel: 'cliente@exemple.test' }), b.caisse);
  // 10 h 30 à Montréal = 15 h 30 UTC : après celle du Hub, même si « 10:30 » semble avant.
  r = await mes(() => { b.poser({ id: 8001, number: '8001', status: 'processing', date_created: '2027-01-05T10:30:00', date_created_gmt: '2027-01-05T15:30:00', billing: { email: 'cliente@exemple.test' } }); });
  check('triées à la vraie heure', memes(r.j.orders.map((o: any) => o.number), ['8001', '10007', '8000']), r.j.orders?.map((o: any) => o.number));
  r = await mes(() => { b.hub.commandes_client = 'panne'; });
  check('Hub en panne : une erreur, jamais une liste incomplète', r.s === 502, r);
  reglage();
  r = await mes(() => { b.hub.commandes_client = 'panne'; });
  check('avant l’ouverture : le Hub n’est pas dérangé', r.s === 200 && b.caisse.length === 0, r);

  const tout = journal.lignes.join('\n');
  check('ni secret, ni carte, ni courriel dans les journaux', !/SECRET-XYZ|ABCD-1234|cliente@/i.test(tout), tout);
  finir();
})();
