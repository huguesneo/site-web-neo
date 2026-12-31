export {};
/*
 * Création de la commande quand NEO Hub tient les cartes et les codes (BOUTIQUE_CARTES=hub),
 * et l'ancien mode laissé intact. WooCommerce, le Hub et la session sont simulés.
 * Lancer : npx tsx scripts/test-boutique-commande.ts
 */
import { compteur } from './outils/faux-navigateur';
import { CARTE, ecouterJournal, installerFausseBoutique, requete, V100, V360, VARIABLES } from './outils/fausse-boutique';

Object.assign(process.env, VARIABLES, { BOUTIQUE_CARTES: 'hub' });
const b = installerFausseBoutique();
ecouterJournal();
const { check, finir } = compteur();
const memes = (a: unknown, x: unknown) => JSON.stringify(a) === JSON.stringify(x);
const N = 'ABCD-1234-EFGH-5678';
const vraieDate = Date;
/** La promotion « 2e produit » est finie : on recule la date pour l'essayer. */
const enNovembre = async <T>(f: () => Promise<T>) => {
  const t = new vraieDate('2026-11-15T12:00:00Z').getTime();
  (globalThis as any).Date = class extends vraieDate { constructor(...a: any[]) { super(...((a.length ? a : [t]) as [])); } static now() { return t; } };
  try { return await f(); } finally { globalThis.Date = vraieDate; }
};

(async () => {
  const route = await import('../app/api/checkout/create-order/route');
  const panier = [{ product_id: 101, quantity: 1 }, { product_id: 102, quantity: 2 }];
  const regles = (plus = {}) => ({ code: { id: 1, code: 'rabais10', discount_type: 'percent', amount: '10', ...plus }, autre_courriel: false, deja_utilise: false });
  const carteLue = (cents: number, plus = {}) => ({ carte: { numero: N, disponible_cents: cents, active: true, expiree: false, ...plus } });
  const reserve = (solde: number) => (c: any) => ({ carte: c.carte ? { id: '77', numero: N, montant_cents: Math.min(solde, c.total_cents) } : null });
  async function creer(corps: any, prep: () => void = () => {}) {
    b.vider(); b.hub.reserver = reserve(0); prep();
    const r = await route.POST(requete({ billing: { email: 'Cliente@exemple.test', first_name: 'Hélène', last_name: 'Côté' }, shipping: {}, items: panier, ...corps }));
    const j = await r.json();
    const envoi = b.appels.find((a) => a.methode === 'POST' && a.chemin === '/orders')?.corps;
    return { s: r.status, j, envoi, o: [...b.commandes.values()][0] };
  }
  const annulee = (x: any) => x.o?.status === 'cancelled' && b.notes.length > 0 && b.ops().at(-1) === 'relacher' && b.caisse.at(-1)!.commande === x.o.id;

  console.log('sans carte ni code');
  let x = await creer({});
  check('lignes comme avant, le Hub n’est pas dérangé', x.s === 200 && memes(x.envoi.line_items, panier) && b.caisse.length === 0 && !x.envoi.meta_data, x.envoi);

  console.log('code promo');
  x = await creer({ couponCode: 'RABAIS10' }, () => { b.hub.code_lire = regles(); });
  check('aucun coupon WooCommerce, prix avant et après par ligne', x.s === 200 && !x.envoi.coupon_lines && memes(x.envoi.line_items, [{ product_id: 101, quantity: 1, subtotal: '33.33', total: '30.00' }, { product_id: 102, quantity: 2, subtotal: '99.90', total: '89.91' }]), x.envoi);
  check('total et rabais rendus', x.j.total === 119.91 && x.j.discountTotal === 13.32, x.j);
  check('lu avec le courriel', memes(b.caisse[0], { op: 'code_lire', code: 'RABAIS10', courriel: 'Cliente@exemple.test' }), b.caisse[0]);
  check('méta _neo_code_promo', b.meta(x.o.id, '_neo_code_promo') === 'rabais10' && b.meta(x.o.id, '_neo_rabais_client') === undefined);
  check('code réservé sur le total final', memes(b.caisse[1], { op: 'reserver', commande: x.o.id, courriel: 'Cliente@exemple.test', total_cents: 11991, code: 'rabais10' }), b.caisse[1]);
  check('aucune commande d’avant n’est cherchée ni annulée', !b.appels.some((a) => a.chemin.includes('status=pending') || a.chemin.includes('/coupons')));
  for (const [nom, rep, statut, dit] of [
    ['introuvable', { ok: false, motif: 'introuvable', erreur: 'x' }, 400, 'invalide'],
    ['réservé à une autre adresse', { ...regles(), autre_courriel: true }, 400, 'autre adresse'],
    ['déjà utilisé', { ...regles(), deja_utilise: true }, 400, 'déjà été utilisé'],
    ['expiré', regles({ date_expires: '2020-01-01' }), 400, 'expiré'],
    ['panne', 'panne', 502, 'retire'],
  ] as const) {
    x = await creer({ couponCode: 'rabais10' }, () => { b.hub.code_lire = rep as any; });
    check(`${nom} → ${statut}, aucune commande`, x.s === statut && x.j.error.includes(dit) && !x.envoi, x.j);
  }
  x = await creer({ couponCode: 'rabais10' }, () => { b.hub.code_lire = regles(); b.bloquer = (_m, c) => (c.startsWith('/products?include') ? 500 : undefined); });
  check('prix illisibles → 502, aucune commande', x.s === 502 && !x.envoi, x.j);
  x = await creer({ couponCode: 'neo-client-auto-13' });
  check('le nom réservé du rabais client est ignoré', x.s === 200 && b.caisse.length === 0);
  x = await creer({ items: [panier[0]], couponCode: 'livre' }, () => { b.hub.code_lire = regles({ code: 'livre', amount: '0', free_shipping: true }); });
  check('livraison gratuite : pas de frais, code réservé, lignes comme avant', x.j.total === 33.33 && b.ops().includes('reserver') && memes(x.envoi.line_items, [panier[0]]), x.envoi);

  console.log('rabais client de 13 %');
  x = await creer({ accessToken: 'j' }, () => { b.cliente = true; });
  check('sur Designs for Health seulement, sans coupon', x.s === 200 && !x.envoi.coupon_lines && memes(x.envoi.line_items[0], { product_id: 101, quantity: 1, subtotal: '33.33', total: '29.00' }) && memes(x.envoi.line_items[1], panier[1]), x.envoi);
  check('méta _neo_rabais_client, rien à réserver', b.meta(x.o.id, '_neo_rabais_client') === '13' && b.caisse.length === 0);
  check('aucun coupon touché dans WordPress', !b.appels.some((a) => a.chemin.startsWith('/coupons')));
  x = await creer({ accessToken: 'j', items: [panier[1]] }, () => { b.cliente = true; });
  check('aucun produit admissible : pas de rabais ni de méta', memes(x.envoi.line_items, [panier[1]]) && b.meta(x.o.id, '_neo_rabais_client') === undefined);
  x = await creer({ accessToken: 'j' }, () => { b.cliente = true; b.bloquer = (_m, c) => (c.startsWith('/products?include') ? 500 : undefined); });
  check('prix illisibles → 502 (jamais plus cher que le panier)', x.s === 502 && !x.envoi, x.j);
  x = await creer({ accessToken: 'j', couponCode: 'rabais10' }, () => { b.cliente = true; b.hub.code_lire = regles(); });
  check('cumulé avec un code : chacun sur le prix d’origine', x.envoi.line_items[0].total === '25.67' && x.j.discountTotal === 17.65 && b.meta(x.o.id, '_neo_rabais_client') === '13' && b.meta(x.o.id, '_neo_code_promo') === 'rabais10', x.envoi);
  const seul = (amount: string, plus = {}) => () => { b.cliente = true; b.hub.code_lire = regles({ code: 'seul', amount, individual_use: true, ...plus }); };
  x = await creer({ accessToken: 'j', items: [panier[0]], couponCode: 'seul' }, seul('20'));
  check('usage individuel : le code gagne', x.envoi.line_items[0].total === '26.66' && b.meta(x.o.id, '_neo_rabais_client') === undefined && b.ops().includes('reserver'), x.envoi);
  x = await creer({ accessToken: 'j', items: [panier[0]], couponCode: 'seul' }, seul('5', { free_shipping: true }));
  check('usage individuel : le 13 % gagne, code ni noté ni réservé, livraison payante', x.envoi.line_items[0].total === '29.00' && b.meta(x.o.id, '_neo_code_promo') === undefined && !b.ops().includes('reserver') && x.j.total === 44, x.j);
  x = await creer({ accessToken: 'j', items: [panier[0]], couponCode: 'seul' }, seul('0', { free_shipping: true }));
  check('livraison gratuite seule et 13 % : les deux, comme au panier', x.j.total === 29 && b.meta(x.o.id, '_neo_code_promo') === 'seul', x.j);

  console.log('promotion « 2e produit »');
  x = await enNovembre(() => creer({ accessToken: 'j', couponCode: 'rabais10' }, () => { b.cliente = true; b.hub.code_lire = regles({ amount: '5' }); }));
  check('elle gagne : frais négatif, plus aucun autre rabais', x.s === 200 && x.envoi.fee_lines?.[0].total === '-16.67' && memes(x.envoi.line_items, panier) && !x.envoi.meta_data && !b.ops().includes('reserver'), x.envoi);
  x = await enNovembre(() => creer({ couponCode: 'rabais10' }, () => { b.hub.code_lire = regles({ amount: '30' }); }));
  check('le code gagne', !x.envoi.fee_lines && b.meta(x.o.id, '_neo_code_promo') === 'rabais10');

  console.log('achat de cartes-cadeaux');
  x = await creer({ items: [{ product_id: CARTE, variation_id: V100, quantity: 30 }, { product_id: CARTE, variation_id: V360, quantity: 21 }] });
  check('plus de 50 cartes : refusé avant de payer, aucune commande', x.s === 400 && x.j.error.includes('50') && !x.envoi, x.j);
  x = await creer({ items: [{ product_id: CARTE, variation_id: V100, quantity: 50 }] });
  check('50 cartes : permis', x.s === 200, x.j);

  console.log('payer avec une carte-cadeau');
  x = await creer({ giftCardNumber: 'abcd1234efgh5678' }, () => { b.hub.carte_lire = carteLue(4000); b.hub.reserver = reserve(4000); });
  check('réponse au navigateur comme avant', memes(x.j, { orderId: x.o.id, total: 93.23, discountTotal: 0, giftCardApplied: 40, isClient: false }), x.j);
  check('réservée sur le total', memes(b.caisse[1], { op: 'reserver', commande: x.o.id, courriel: 'Cliente@exemple.test', total_cents: 13323, carte: N }), b.caisse);
  check('métas de la carte', b.meta(x.o.id, '_neo_gift_card_number') === N && b.meta(x.o.id, '_neo_gift_card_id') === '77' && b.meta(x.o.id, '_neo_gift_card_amount') === '40.00');
  check('note : 4 derniers caractères seulement', b.notes.length === 1 && b.notes[0].includes('5678') && !b.notes[0].includes('ABCD') && b.notes[0].includes('Helcim'), b.notes);
  x = await creer({ items: [panier[0]], giftCardNumber: N }, () => { b.hub.carte_lire = carteLue(50000); b.hub.reserver = reserve(50000); });
  check('livraison comprise dans le montant réservé', b.caisse[1].total_cents === 4833 && x.j.total === 0 && x.j.giftCardApplied === 48.33, x.j);
  x = await creer({ giftCardNumber: N }, () => { b.hub.carte_lire = carteLue(4000); b.hub.reserver = reserve(1000); });
  check('le montant du Hub fait foi', x.j.giftCardApplied === 10 && b.meta(x.o.id, '_neo_gift_card_amount') === '10.00', x.j);
  for (const [nom, rep, statut] of [['introuvable', { ok: false, motif: 'introuvable' }, 400], ['désactivée', carteLue(100, { active: false }), 400], ['expirée', carteLue(100, { expiree: true }), 400], ['vide', carteLue(0), 400], ['panne', 'panne', 502]] as const) {
    x = await creer({ giftCardNumber: N }, () => { b.hub.carte_lire = rep as any; });
    check(`carte ${nom} → ${statut}, aucune commande`, x.s === statut && !x.envoi, x.j);
  }

  console.log('réservation refusée ou sans réponse');
  x = await creer({ giftCardNumber: N }, () => { b.hub.carte_lire = carteLue(4000); b.hub.reserver = { ok: false, motif: 'carte_occupee', erreur: 'Cette carte sert à une autre commande en ce moment.' }; });
  check('refus : la phrase du Hub, commande annulée et relâchée', x.s === 409 && x.j.error === 'Cette carte sert à une autre commande en ce moment.' && annulee(x), { j: x.j, ops: b.ops() });
  check('la note ne porte pas le numéro', !b.notes.join().includes('ABCD'), b.notes);
  x = await creer({ couponCode: 'rabais10' }, () => { b.hub.code_lire = regles(); b.hub.reserver = 'panne'; });
  check('panne : 502, commande annulée et relâchée', x.s === 502 && annulee(x), { j: x.j, ops: b.ops() });
  x = await creer({ giftCardNumber: N }, () => { b.hub.carte_lire = carteLue(4000); b.hub.reserver = reserve(4000); b.bloquer = (m, _c, k) => (m === 'PUT' && k?.meta_data ? 500 : undefined); });
  check('métas refusées par WooCommerce : annulée et relâchée', x.s === 502 && annulee(x) && !b.notes.join().includes('ABCD'), b.notes);
  x = await creer({ couponCode: 'rabais10' }, () => { b.hub.code_lire = regles(); b.bloquer = (m, c) => (m === 'POST' && c === '/orders' ? 500 : undefined); });
  check('WooCommerce plante : le code promo n’est pas accusé', x.s === 502 && !x.j.error.includes('rabais10'), x.j);

  console.log('acheter des cartes-cadeaux');
  x = await creer({ accessToken: 'j', items: [{ product_id: CARTE, variation_id: V360, quantity: 2 }, { product_id: CARTE, variation_id: V100, quantity: 1 }, panier[1]] }, () => { b.cliente = true; });
  const metas = (i: number) => x.envoi.line_items[i].meta_data;
  check('chaque ligne de carte : laissée au Hub, avec sa valeur', memes(metas(0), [{ key: '_pw_gift_cards_created', value: 'hub' }, { key: '_neo_carte_valeur_cents', value: '36000' }]) && metas(1)[1].value === '10000' && !metas(2), x.envoi.line_items);
  check('rabais client sur les cartes : frais négatif hors taxes, comme avant', memes(x.envoi.fee_lines, [{ name: 'Rabais client carte-cadeau', total: '-120.00', tax_status: 'none' }]), x.envoi.fee_lines);
  x = await creer({ accessToken: 'j', giftCardNumber: N, items: [{ product_id: CARTE, variation_id: V360, quantity: 1 }] }, () => { b.cliente = true; b.hub.carte_lire = carteLue(50000); b.hub.reserver = reserve(36000); });
  check('payée avec une autre carte-cadeau : aucun rabais client', x.s === 200 && !x.envoi.fee_lines?.length && x.j.giftCardApplied === 360, { envoi: x.envoi, j: x.j });
  x = await creer({ items: [{ product_id: CARTE, variation_id: V360, quantity: 1 }], couponCode: 'rabais10' }, () => { b.hub.code_lire = regles(); });
  check('un code qui baisse le prix ne change pas la valeur de la carte', x.envoi.line_items[0].total === '324.00' && metas(0)[1].value === '36000', x.envoi.line_items);
  x = await creer({ items: [{ product_id: CARTE, variation_id: V360, quantity: 1 }] }, () => { b.bloquer = (_m, c) => (c.includes('/variations') ? 500 : undefined); });
  check('valeur illisible → 502, aucune vente d’une carte sans valeur', x.s === 502 && !x.envoi, x.j);

  console.log('cueillette');
  x = await creer({ items: [panier[0]], pickup: true, couponCode: 'rabais10' }, () => { b.hub.code_lire = regles(); });
  check('sa méta reste à côté de celles du code', x.envoi.meta_data.length === 2 && x.j.total === 30, x.envoi.meta_data);

  console.log('ancien mode');
  delete process.env.BOUTIQUE_CARTES;
  const ancien = () => { b.coupons = { rabais10: { id: 1, code: 'rabais10', discount_type: 'percent', amount: '10' } }; b.cartesPw = { [N]: { id: '7', balance: 40 } }; b.cliente = true; };
  x = await creer({ accessToken: 'j', couponCode: 'rabais10', giftCardNumber: N, items: [...panier, { product_id: CARTE, variation_id: V360, quantity: 1 }] }, ancien);
  check('coupons WooCommerce, lignes nues, Hub jamais appelé', memes(x.envoi.coupon_lines, [{ code: 'rabais10' }, { code: 'neo-client-auto-13' }]) && x.envoi.line_items.every((l: any) => !l.meta_data && !l.total) && !x.envoi.meta_data && b.caisse.length === 0, x.envoi);
  check('carte lue dans WordPress', x.j.giftCardApplied === 40 && b.meta(x.o.id, '_neo_gift_card_id') === '7' && b.notes[0].includes(N));
  finir();
})();
