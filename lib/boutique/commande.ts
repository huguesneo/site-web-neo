/**
 * Créer une commande quand NEO Hub tient les cartes-cadeaux et les codes promo.
 * WooCommerce reçoit le résultat (prix après rabais, méta de la carte), jamais les règles.
 */
import { GIFT_CARD_PRODUCT_ID, giftCardFaceValue } from '../../constants';
import { evaluateCoupon, priceCartLines, type CartLineIn, type CouponEvaluation, type PricedLine } from '../coupon-rules';
import { wc } from '../payments/wc';
import { codeLire } from './caisse';
import { rabaisParLigne, type Rabais } from './rabais';

/** Métas de la commande : le code promo utilisé et le rabais client (en %). */
export const META_CODE = '_neo_code_promo';
export const META_RABAIS_CLIENT = '_neo_rabais_client';
/**
 * Métas d'une ligne de carte-cadeau achetée. « hub » : l'extension de WordPress saute la
 * ligne, le Hub crée la carte. La valeur est celle d'UNE carte, jamais le prix payé.
 */
export const META_CREEES = '_pw_gift_cards_created';
export const META_VALEUR = '_neo_carte_valeur_cents';
export const META_NUMERO = 'pw_gift_card_number';

/** Le Hub crée au plus 50 cartes par commande. */
export const MAX_CARTES = 50;

type Refus = { ok: false; statut: 400 | 502; erreur: string };

/** Le code promo saisi, toutes règles vérifiées, avec les vrais prix du panier. */
export async function lireCodePromo(saisi: string, courriel: string, panier: CartLineIn[]): Promise<Refus | { ok: true; code: string; parArticle: boolean; ev: CouponEvaluation; prix: PricedLine[] }> {
  const non = (erreur: string): Refus => ({ ok: false, statut: 400, erreur });
  const [lu, prix] = await Promise.all([codeLire(saisi, courriel), priceCartLines(panier)]);
  if (lu.type === 'refus') return non('Ce code promo est invalide.');
  // WooCommerce ne vérifie plus les codes : sans réponse, on n'accepte jamais un code à l'aveugle.
  if (lu.type === 'panne' || !prix) {
    return { ok: false, statut: 502, erreur: 'Impossible de vérifier ton code promo pour le moment. Réessaie dans un instant ou retire-le.' };
  }
  const ev = evaluateCoupon(lu.code, prix);
  if (ev.error) return non(ev.error);
  if (lu.autre_courriel) return non('Ce code promo est réservé à une autre adresse courriel.');
  if (lu.deja_utilise) return non('Ce code promo a déjà été utilisé avec cette adresse courriel (limite par personne atteinte).');
  return { ok: true, code: lu.code.code, parArticle: lu.code.discount_type === 'fixed_product', ev, prix };
}

/** Valeur faciale en dollars de chaque variante de la carte-cadeau, lue dans son nom (« 360 $ » → 360). null = panne. */
export async function lireValeursCartes(): Promise<Map<number, number> | null> {
  try {
    const res = await fetch(wc(`/products/${GIFT_CARD_PRODUCT_ID}/variations?per_page=100`));
    if (!res.ok) return null;
    const variantes: Array<{ id: number; attributes?: Array<{ option: string }> }> = await res.json();
    return new Map(variantes.map((v) => [v.id, giftCardFaceValue((v.attributes ?? []).map((a) => a.option).join(' '))]));
  } catch {
    return null;
  }
}

/** Les lignes à envoyer à WooCommerce, rabais compris. */
export async function preparerLignes(panier: CartLineIn[], prix: PricedLine[] | null, rabais: Rabais): Promise<Refus | { ok: true; lignes: object[]; rabaisClient: boolean }> {
  const calcul = prix && rabaisParLigne(prix, rabais);
  const cartes = panier.some((l) => l.product_id === GIFT_CARD_PRODUCT_ID);
  const valeurs = cartes ? await lireValeursCartes() : null;
  const lignes: object[] = [];
  for (const [i, l] of panier.entries()) {
    const ligne = { ...l, ...calcul?.lignes[i] };
    if (l.product_id !== GIFT_CARD_PRODUCT_ID) { lignes.push(ligne); continue; }
    const valeur = valeurs?.get(l.variation_id ?? 0);
    // Jamais vendre une carte dont on ne connaît pas la valeur : personne ne pourrait la créer ensuite.
    if (!valeur) return { ok: false, statut: 502, erreur: 'Impossible de préparer ta carte-cadeau pour le moment. Réessaie dans un instant.' };
    lignes.push({ ...ligne, meta_data: [{ key: META_CREEES, value: 'hub' }, { key: META_VALEUR, value: String(valeur * 100) }] });
  }
  return { ok: true, lignes, rabaisClient: (calcul?.clientCents ?? 0) > 0 };
}

/** Un numéro de carte tel qu'on peut l'écrire dans une note. Un numéro court, choisi à la main, ne montre rien. */
export const masquer = (numero: string) => `••••${numero.length > 8 ? numero.slice(-4) : ''}`;
