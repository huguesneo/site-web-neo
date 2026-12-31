import { NextRequest, NextResponse } from 'next/server';
import { isClientDiscountEligible, GIFT_CARD_PRODUCT_ID, giftCardClientDiscount, shippingFeeFor, SHIPPING_LABEL, NEO_ACCOMPANIMENT_WC_CATEGORY_ID } from '../../../../constants';
import { fetchCouponByCode, priceCartLines, evaluateCoupon, emailAllowed, perUserLimitReached, releaseUnpaidCouponHolds, type PricedLine } from '../../../../lib/coupon-rules';
import { normalizeGiftCardNumber, fetchGiftCardByNumber, isExpired, GC_META_NUMBER, GC_META_ID, GC_META_AMOUNT } from '../../../../lib/gift-card';
import { CARTE_INTROUVABLE, caisseActive, carteLire, carteRefusee, reserver } from '../../../../lib/boutique/caisse';
import { lireCodePromo, lireValeursCartes, masquer, MAX_CARTES, META_CODE, META_RABAIS_CLIENT, preparerLignes } from '../../../../lib/boutique/commande';
import { creerDansLeHub, versLeHub } from '../../../../lib/boutique/commandes';
import { verifyIsClient } from '../../../../lib/boutique/session';
import type { Rabais } from '../../../../lib/boutique/rabais';
import { cancelOrderWithNote, describeWcError } from '../../../../lib/order-notes';
import { PICKUP_META_KEY, PICKUP_SHIPPING_TITLE } from '../../../../lib/pickup';
import { paymentMethodFor, resolveProvider } from '../../../../lib/payments/provider';
import { computeDeuxiemeA50, isPromoDeuxiemeActive, isPromoExcludedProductId, promoDeuxiemeWins, PROMO_DEUXIEME_NOM } from '../../../../lib/promo-deuxieme-50';

/**
 * Route serveur — crée la commande WooCommerce de façon SÛRE.
 *
 * Principe : le navigateur n'envoie QUE la liste des produits (product_id +
 * quantité) et son jeton de session. Le serveur :
 *   1. vérifie le jeton Supabase (→ est-ce un vrai client connecté ?),
 *   2. applique le coupon promo éventuel + le rabais client (-13 %) si la
 *      session est valide,
 *   3. laisse WooCommerce recalculer le total à partir des VRAIS prix + taxes.
 *
 * Aucun montant ne vient du navigateur : il ne peut donc pas être trafiqué.
 *
 * BOUTIQUE_CARTES=hub : les cartes-cadeaux et les codes promo sont dans NEO Hub. Le site
 * calcule tous les rabais, les écrit sur les lignes (aucun coupon WooCommerce) et réserve
 * la carte et le code dans le Hub avant le paiement.
 *
 * BOUTIQUE_COMMANDES=hub : NEO Hub calcule et crée la commande lui-même (lib/boutique/commandes) ;
 * rien de ce qui suit ne sert alors.
 */

export const runtime = 'nodejs';

const WC_BASE = process.env.WC_URL;
const WC_KEY = process.env.WC_KEY;
const WC_SECRET = process.env.WC_SECRET;

// Coupon WooCommerce qui porte le rabais client (-13 %). Le code est
// volontairement non devinable et n'est JAMAIS envoyé au navigateur :
// seul le serveur l'applique, après vérification de la session Supabase.
const CLIENT_COUPON_CODE = process.env.WC_CLIENT_COUPON_CODE || 'neo-client-auto-13';
const CLIENT_COUPON_PERCENT = '13';

// Le rabais -13 % ne s'applique QU'AUX produits Designs for Health. Le coupon WooCommerce
// est donc restreint via `product_ids` à la liste de ces produits (recalculée à chaque
// commande pour rester à jour). Si le panier ne contient AUCUN produit admissible, on
// n'ajoute pas le coupon (sinon WooCommerce le rejette → commande échouée).

interface LineItemIn { product_id: number | string; variation_id?: number | string; quantity: number; }
interface Body {
  items: LineItemIn[];
  billing: Record<string, string>;
  shipping: Record<string, string>;
  customer_note?: string;
  couponCode?: string | null;
  giftCardNumber?: string | null;
  /** Cueillette en clinique : aucuns frais de livraison. */
  pickup?: boolean;
  accessToken?: string | null;
  /** Total montré à la cliente, en cents (commandes du Hub seulement). */
  totalVuCents?: number;
}

function wc(path: string): string {
  const u = new URL(`${WC_BASE}/wp-json/wc/v3${path}`);
  u.searchParams.set('consumer_key', WC_KEY as string);
  u.searchParams.set('consumer_secret', WC_SECRET as string);
  return u.toString();
}

/**
 * Récupère les IDs de TOUS les produits admissibles au rabais (marque Designs for Health).
 * Sert à restreindre le coupon (`product_ids`) et à vérifier l'éligibilité du panier.
 * Retourne null en cas d'échec (→ on laisse WooCommerce trancher, sans casser la commande).
 */
async function fetchDfhProductIds(): Promise<Set<number> | null> {
  try {
    const ids = new Set<number>();
    for (let page = 1; page <= 5; page++) {
      const res = await fetch(wc(`/products?per_page=100&status=publish&page=${page}`));
      if (!res.ok) return ids.size ? ids : null;
      const batch: Array<{ id: number; name: string }> = await res.json();
      if (!Array.isArray(batch) || batch.length === 0) break;
      for (const p of batch) if (isClientDiscountEligible(p.name)) ids.add(p.id);
      if (batch.length < 100) break;
    }
    return ids;
  } catch {
    return null;
  }
}

/**
 * S'assure que le coupon client existe (le crée au besoin) ET qu'il est restreint aux
 * produits Designs for Health via `product_ids`. Auto-réparation à chaque commande.
 */
async function ensureClientCoupon(dfhIds: Set<number>): Promise<boolean> {
  const product_ids = [...dfhIds];
  try {
    const res = await fetch(wc(`/coupons?code=${encodeURIComponent(CLIENT_COUPON_CODE)}`));
    if (res.ok) {
      const arr = await res.json();
      if (Array.isArray(arr) && arr.length > 0) {
        const existing = arr[0];
        await fetch(wc(`/coupons/${existing.id}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product_ids, excluded_product_categories: [] }),
        });
        return true;
      }
    }
    const create = await fetch(wc('/coupons'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: CLIENT_COUPON_CODE,
        discount_type: 'percent',
        amount: CLIENT_COUPON_PERCENT,
        individual_use: false,
        product_ids,
        description: 'Rabais client automatique NEO — Designs for Health uniquement (appliqué côté serveur, ne pas diffuser).',
      }),
    });
    return create.ok;
  } catch {
    return false;
  }
}

/**
 * Rabais client carte-cadeau (clients seulement) : somme des rabais FIXES selon le montant
 * de chaque variante achetée. Lit les VRAIS prix des variantes côté serveur (jamais ceux du
 * client) pour décider du rabais. Retourne 0 si rien d'applicable.
 */
async function giftCardClientDiscountTotal(
  giftLines: Array<{ variation_id?: number; quantity: number }>,
): Promise<number> {
  if (giftLines.length === 0) return 0;
  // Valeur faciale lue depuis le libellé de la variante (ex. "360 $" → 360), comme côté client.
  const faceById = await lireValeursCartes();
  let total = 0;
  for (const gl of giftLines) {
    const face = gl.variation_id ? faceById?.get(gl.variation_id) : undefined;
    if (face !== undefined) total += giftCardClientDiscount(String(GIFT_CARD_PRODUCT_ID), face) * gl.quantity;
  }
  return total;
}

/**
 * IDs des produits NUMÉRIQUES à exclure du calcul des frais de livraison : la carte-cadeau
 * (#5531) + tous les produits de la catégorie « Accompagnement NEO » (suivis / NEOflow).
 * Ces produits ne génèrent pas de frais et ne comptent pas dans le seuil de livraison
 * gratuite. Renvoie au moins la carte-cadeau, même si l'appel catégorie échoue.
 */
async function fetchDigitalProductIds(): Promise<Set<number>> {
  const ids = new Set<number>([GIFT_CARD_PRODUCT_ID]);
  try {
    const res = await fetch(wc(`/products?per_page=100&status=publish&category=${NEO_ACCOMPANIMENT_WC_CATEGORY_ID}`));
    if (res.ok) {
      const batch: Array<{ id: number }> = await res.json();
      if (Array.isArray(batch)) for (const p of batch) ids.add(p.id);
    }
  } catch { /* on conserve au moins la carte-cadeau */ }
  return ids;
}

/**
 * Filet de sécurité : revérifie le stock RÉEL côté WooCommerce juste avant la commande.
 * Le catalogue affiché est mis en cache (~10 min) ; un article a pu passer en rupture
 * entre-temps. On lit le statut actuel et on renvoie les NOMS des articles épuisés.
 * Seul 'outofstock' bloque (un 'onbackorder' / réappro reste commandable). Fail-open :
 * en cas d'échec d'appel, on renvoie [] et on laisse WooCommerce trancher au moment de
 * la création — on ne casse jamais une commande à cause d'un check qui échoue.
 */
async function findOutOfStockNames(
  lineItems: Array<{ product_id: number; variation_id?: number }>,
): Promise<string[]> {
  try {
    const productIds = [...new Set(lineItems.map((i) => i.product_id))];
    const res = await fetch(wc(`/products?include=${productIds.join(',')}&per_page=100`));
    if (!res.ok) return [];
    const products: Array<{ id: number; name: string; stock_status: string }> = await res.json();
    const byId = new Map(products.map((p) => [p.id, p]));

    // Variantes : on charge les variantes des produits concernés pour lire leur statut propre.
    const variationProductIds = [...new Set(lineItems.filter((i) => i.variation_id).map((i) => i.product_id))];
    const variationsByProduct = new Map<number, Array<{ id: number; stock_status: string }>>();
    await Promise.all(
      variationProductIds.map(async (pid) => {
        try {
          const r = await fetch(wc(`/products/${pid}/variations?per_page=100`));
          if (r.ok) variationsByProduct.set(pid, await r.json());
        } catch { /* ignore : fail-open pour ce produit */ }
      }),
    );

    const out = new Set<string>();
    for (const li of lineItems) {
      const p = byId.get(li.product_id);
      const name = p?.name || `Produit #${li.product_id}`;
      if (li.variation_id) {
        const v = (variationsByProduct.get(li.product_id) ?? []).find((x) => x.id === li.variation_id);
        if (v && v.stock_status === 'outofstock') out.add(name);
      } else if (p && p.stock_status === 'outofstock') {
        out.add(name);
      }
    }
    return [...out];
  } catch {
    return [];
  }
}

/**
 * Produits à formats/saveurs envoyés SANS variation.
 *
 * WooCommerce accepte la ligne mais l'enregistre sur le produit parent : format absent
 * du courriel et du bon de préparation, prix du parent facturé, stock de la variante
 * non décrémenté. L'interface empêche ce cas, mais un panier resté en localStorage
 * avant le correctif peut encore le produire — on refuse donc la commande.
 *
 * Fail-open sur échec réseau (on ne casse pas une vente pour une panne passagère) :
 * on ne bloque que si l'on SAIT que le produit est variable.
 */
async function findMissingVariationNames(
  lineItems: Array<{ product_id: number; variation_id?: number }>,
): Promise<string[]> {
  try {
    const suspects = lineItems.filter((i) => !i.variation_id);
    if (suspects.length === 0) return [];
    const ids = [...new Set(suspects.map((i) => i.product_id))];
    const res = await fetch(wc(`/products?include=${ids.join(',')}&per_page=100`));
    if (!res.ok) return [];
    const products: Array<{ id: number; name: string; type: string }> = await res.json();
    const variableById = new Map(
      products.filter((p) => p.type === 'variable').map((p) => [p.id, p.name]),
    );
    const out = new Set<string>();
    for (const li of suspects) {
      const name = variableById.get(li.product_id);
      if (name) out.add(name);
    }
    return [...out];
  } catch {
    return [];
  }
}

/**
 * Commandes « orphelines » : WordPress peut planter APRÈS avoir enregistré la
 * commande (ex. plugin de coupons incompatible avec l'API → « Une erreur critique
 * est survenue »). Le client reçoit une erreur, n'a pas de numéro de commande et
 * ne pourra jamais la payer : elle resterait « en attente » pour toujours. On
 * retrouve donc les commandes créées par CETTE requête — même courriel, mêmes
 * produits, créées par l'API depuis son début, jamais payées — pour les annuler.
 * Critères stricts pour ne jamais toucher une autre commande. Non bloquant.
 */
async function findOrphanOrderIds(
  startedAtMs: number,
  email: string,
  productIds: number[],
): Promise<number[]> {
  const e = email.trim().toLowerCase();
  if (!e) return [];
  try {
    // Les 20 commandes « pending » les plus récentes suffisent : on cherche une
    // commande créée il y a quelques secondes.
    const res = await fetch(wc('/orders?status=pending&per_page=20&orderby=date&order=desc'), { cache: 'no-store' });
    if (!res.ok) return [];
    const orders: Array<{
      id: number;
      created_via?: string;
      transaction_id?: string;
      date_paid?: string | null;
      date_created_gmt?: string;
      billing?: { email?: string };
      line_items?: Array<{ product_id?: number }>;
    }> = await res.json();
    const wanted = [...new Set(productIds)].sort().join(',');
    return (Array.isArray(orders) ? orders : [])
      .filter((o) => {
        const created = Date.parse(`${o.date_created_gmt ?? ''}Z`);
        const products = [...new Set((o.line_items ?? []).map((li) => Number(li.product_id)))].sort().join(',');
        return (
          o.created_via === 'rest-api' &&
          !o.transaction_id &&
          !o.date_paid &&
          (o.billing?.email ?? '').toLowerCase() === e &&
          Number.isFinite(created) &&
          created >= startedAtMs - 5000 &&
          products === wanted
        );
      })
      .map((o) => o.id);
  } catch {
    return [];
  }
}

export async function POST(req: NextRequest) {
  const startedAtMs = Date.now();
  if (!WC_BASE || !WC_KEY || !WC_SECRET) {
    return NextResponse.json({ error: 'Configuration WooCommerce manquante côté serveur.' }, { status: 500 });
  }

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  if (versLeHub(body.billing?.email)) {
    const { statut, corps } = await creerDansLeHub(body, await verifyIsClient(body.accessToken));
    return NextResponse.json(corps, { status: statut });
  }

  // Articles : on ne garde QUE product_id (+ variation_id) + quantité (jamais de prix du client).
  const line_items = (body.items ?? [])
    .map((i) => {
      const variationId = Number(i.variation_id);
      return {
        product_id: Number(i.product_id),
        quantity: Math.max(1, Number(i.quantity) || 1),
        ...(Number.isInteger(variationId) && variationId > 0 ? { variation_id: variationId } : {}),
      };
    })
    .filter((i) => Number.isInteger(i.product_id) && i.product_id > 0);

  if (line_items.length === 0) {
    return NextResponse.json({ error: 'Panier vide ou articles invalides.' }, { status: 400 });
  }

  // Filets de sécurité : rupture depuis l'affichage, et format manquant sur un
  // produit à variantes (panier obsolète). Les deux checks sont indépendants.
  const [outOfStock, missingVariation] = await Promise.all([
    findOutOfStockNames(line_items),
    findMissingVariationNames(line_items),
  ]);

  if (missingVariation.length > 0) {
    const liste = missingVariation.join(', ');
    const plural = missingVariation.length > 1;
    return NextResponse.json(
      {
        error: `Il manque un choix de format pour ${liste}. Veuillez ${plural ? 'retirer ces produits' : 'retirer ce produit'} de votre panier et ${plural ? 'les' : 'le'} rajouter en choisissant le format souhaité.`,
        missingVariation,
      },
      { status: 400 },
    );
  }

  if (outOfStock.length > 0) {
    const liste = outOfStock.join(', ');
    return NextResponse.json(
      {
        error: `Désolé, ${outOfStock.length > 1 ? 'ces produits sont' : 'ce produit est'} en rupture de stock : ${liste}. Veuillez ${outOfStock.length > 1 ? 'les' : 'le'} retirer de votre panier pour continuer.`,
        outOfStock,
      },
      { status: 409 },
    );
  }

  const hub = caisseActive();
  const cartesAchetees = line_items.filter((i) => i.product_id === GIFT_CARD_PRODUCT_ID).reduce((n, i) => n + i.quantity, 0);
  if (hub && cartesAchetees > MAX_CARTES) {
    return NextResponse.json({ error: `Une commande contient au plus ${MAX_CARTES} cartes-cadeaux. Fais plusieurs commandes, ou écris-nous.` }, { status: 400 });
  }
  const isClient = await verifyIsClient(body.accessToken);

  // ── Codes promo ─────────────────────────────────────────────────────────────
  // TOUTES les règles WooCommerce du code saisi sont appliquées ICI (lib/coupon-rules) :
  // l'API WooCommerce ne les vérifie que partiellement pour les commandes créées par le
  // site. On refuse aussi toute tentative d'utiliser le coupon client -13 % en manuel.
  const coupon_lines: { code: string }[] = [];
  const userCoupon = (body.couponCode || '').trim();
  const billingEmail = String(body.billing?.email ?? '');

  // Rabais client -13 % : seulement si la session est valide ET si le panier contient au
  // moins un produit Designs for Health (sinon le coupon — restreint à ces produits —
  // serait refusé par WooCommerce et ferait échouer la commande). Fail-closed : si on ne
  // peut pas déterminer la liste des produits admissibles, on n'applique aucun rabais.
  let dfhIds: Set<number> | null = null;
  let wantClientCoupon = false;
  if (isClient) {
    dfhIds = await fetchDfhProductIds();
    wantClientCoupon = !!(dfhIds && dfhIds.size > 0 && line_items.some((i) => dfhIds!.has(i.product_id)));
  }

  let applyUserCoupon = false;
  let userFreeShipping = false;
  let userCouponDiscount = 0; // rabais estimé du code (sert à l'arbitrage avec la promo « 2e produit »)
  // Mode Hub seulement : vrais prix du panier et rabais à écrire sur les lignes.
  let prixLus: PricedLine[] | null = null;
  let codeHub: { nom: string; rabais: Rabais['code'] } | null = null;
  const codeSaisi = !!userCoupon && userCoupon.toLowerCase() !== CLIENT_COUPON_CODE.toLowerCase();
  if (codeSaisi && hub) {
    const lu = await lireCodePromo(userCoupon, billingEmail, line_items);
    if (lu.ok === false) return NextResponse.json({ error: lu.erreur }, { status: lu.statut });
    prixLus = lu.prix;
    codeHub = { nom: lu.code, rabais: { rabais: lu.ev.discount, lignes: lu.ev.eligibleLineKeys, parArticle: lu.parArticle } };
    applyUserCoupon = true;
    userFreeShipping = lu.ev.freeShipping;
    userCouponDiscount = lu.ev.discount;
    // « Le meilleur des deux », exactement comme le panier : un code sans rabais (livraison
    // gratuite) ne s'oppose pas au -13 %.
    if (lu.ev.individualUse && lu.ev.discount > 0 && wantClientCoupon && dfhIds) {
      const clientDiscount = lu.prix
        .filter((l) => dfhIds!.has(l.product_id))
        .reduce((s, l) => s + l.unitPrice * l.quantity, 0) * (parseFloat(CLIENT_COUPON_PERCENT) / 100);
      if (clientDiscount > lu.ev.discount) applyUserCoupon = false;
      else wantClientCoupon = false;
    }
  } else if (codeSaisi) {
    // Libère d'abord les tentatives impayées du client (paiement échoué / page fermée)
    // pour qu'elles ne comptent pas contre sa limite d'utilisation.
    await releaseUnpaidCouponHolds(userCoupon, billingEmail);

    const coupon = await fetchCouponByCode(userCoupon);
    if (coupon === null) {
      return NextResponse.json({ error: 'Ce code promo est invalide.' }, { status: 400 });
    }
    if (coupon === undefined) {
      // Échec réseau : fail-open — on pousse le code et WooCommerce tranchera au moment
      // de créer la commande, plutôt que de bloquer un client pour une panne passagère.
      applyUserCoupon = true;
    } else {
      userFreeShipping = coupon.free_shipping === true;
      const priced = await priceCartLines(line_items);
      if (!priced) {
        applyUserCoupon = true; // fail-open (données produit indisponibles)
      } else {
        const ev = evaluateCoupon(coupon, priced);
        if (ev.error) {
          return NextResponse.json({ error: ev.error }, { status: 400 });
        }
        if (!emailAllowed(coupon, billingEmail)) {
          return NextResponse.json({ error: 'Ce code promo est réservé à une autre adresse courriel.' }, { status: 400 });
        }
        if (await perUserLimitReached(coupon, billingEmail)) {
          return NextResponse.json(
            { error: 'Ce code promo a déjà été utilisé avec cette adresse courriel (limite par personne atteinte).' },
            { status: 400 },
          );
        }
        applyUserCoupon = true;
        userCouponDiscount = ev.discount;
        // « Le meilleur des deux » : un code « usage individuel » (règle WooCommerce) ne
        // se cumule pas avec le rabais client -13 % — on applique le plus avantageux
        // pour le client. Même arbitrage que l'affichage du panier (CartContext).
        if (ev.individualUse && wantClientCoupon && dfhIds) {
          const clientDiscount = priced
            .filter((l) => dfhIds!.has(l.product_id))
            .reduce((s, l) => s + l.unitPrice * l.quantity, 0) * (parseFloat(CLIENT_COUPON_PERCENT) / 100);
          if (clientDiscount > ev.discount) applyUserCoupon = false;
          else wantClientCoupon = false;
        }
      }
    }
  }

  // Rabais client carte-cadeau (montant fixe par variante) : clients seulement, et
  // seulement si une carte-cadeau est au panier. Calculé ICI (avant d'ajouter les rabais à
  // la commande) pour pouvoir l'arbitrer avec la promotion « 2e produit à -50 % ».
  // Jamais sur une carte payée avec une autre carte-cadeau : on en referait sans fin.
  let gcDiscount = 0;
  if (isClient && !body.giftCardNumber?.trim()) {
    const giftLines = line_items
      .filter((i) => i.product_id === GIFT_CARD_PRODUCT_ID)
      .map((i) => ({ variation_id: (i as { variation_id?: number }).variation_id, quantity: i.quantity }));
    gcDiscount = await giftCardClientDiscountTotal(giftLines);
  }

  // ── Promotion « 2e produit à -50 % » ────────────────────────────────────────
  // Automatique, calculée sur les VRAIS prix lus dans WooCommerce (jamais ceux du
  // navigateur). Ne se cumule avec AUCUN autre rabais (client -13 %, rabais carte-cadeau
  // client, code promo) : si elle est strictement plus avantageuse, on retire les autres.
  // Fail-closed : si les prix sont illisibles alors que le panier compte au moins 2 unités
  // admissibles, on refuse (sinon le client paierait plus que le total affiché au panier).
  let promoDiscount = 0;
  let promoPhysicalDiscount = 0;
  let promoNote = '';
  if (isPromoDeuxiemeActive()) {
    const eligibleQty = line_items
      .filter((i) => !isPromoExcludedProductId(i.product_id))
      .reduce((n, i) => n + i.quantity, 0);
    if (eligibleQty >= 2) {
      const pricedAll = await priceCartLines(line_items);
      if (!pricedAll) {
        return NextResponse.json(
          { error: 'Impossible de valider la promotion « 2e produit à -50 % » pour le moment. Réessayez dans un instant.' },
          { status: 502 },
        );
      }
      const digitalIds = await fetchDigitalProductIds();
      const promo = computeDeuxiemeA50(
        pricedAll.map((l) => ({
          key: `${l.product_id}:${l.variation_id ?? 0}`,
          unitPrice: l.unitPrice,
          quantity: l.quantity,
          excluded: isPromoExcludedProductId(l.product_id),
          physical: !digitalIds.has(l.product_id),
        })),
      );
      // Rabais « autres » réellement retenus à ce stade (après l'arbitrage code / -13 %).
      const clientPctDiscount = wantClientCoupon && dfhIds
        ? pricedAll
            .filter((l) => dfhIds!.has(l.product_id))
            .reduce((sum, l) => sum + l.unitPrice * l.quantity, 0) * (parseFloat(CLIENT_COUPON_PERCENT) / 100)
        : 0;
      const otherDiscounts = (applyUserCoupon ? userCouponDiscount : 0) + clientPctDiscount + gcDiscount;
      if (promoDeuxiemeWins(promo.discount, otherDiscounts)) {
        promoDiscount = promo.discount;
        promoPhysicalDiscount = promo.physicalDiscount;
        promoNote = `${PROMO_DEUXIEME_NOM} : ${promo.discountedUnits} unité(s) sur ${promo.eligibleUnits} à -50 % (${promo.discount.toFixed(2)} $, avant taxes). Autres rabais retirés (non cumulables) : code ${applyUserCoupon ? userCoupon : 'aucun'}, rabais client ${clientPctDiscount.toFixed(2)} $, rabais carte-cadeau client ${gcDiscount.toFixed(2)} $.`;
        applyUserCoupon = false;
        userFreeShipping = false;
        wantClientCoupon = false;
        gcDiscount = 0;
      }
    }
  }

  let lignesCommande: object[] = line_items;
  const metas: Array<{ key: string; value: string }> = [];
  if (hub) {
    if (wantClientCoupon && !prixLus) {
      prixLus = await priceCartLines(line_items);
      if (!prixLus) {
        return NextResponse.json({ error: 'Impossible de calculer ton rabais client pour le moment. Réessaie dans un instant.' }, { status: 502 });
      }
    }
    const pretes = await preparerLignes(line_items, prixLus, {
      code: applyUserCoupon && codeHub ? codeHub.rabais : undefined,
      client: wantClientCoupon && dfhIds ? dfhIds : undefined,
    });
    if (pretes.ok === false) return NextResponse.json({ error: pretes.erreur }, { status: pretes.statut });
    lignesCommande = pretes.lignes;
    if (applyUserCoupon && codeHub) metas.push({ key: META_CODE, value: codeHub.nom });
    if (pretes.rabaisClient) metas.push({ key: META_RABAIS_CLIENT, value: CLIENT_COUPON_PERCENT });
  } else {
    if (applyUserCoupon) coupon_lines.push({ code: userCoupon });
    if (wantClientCoupon && dfhIds && (await ensureClientCoupon(dfhIds))) {
      coupon_lines.push({ code: CLIENT_COUPON_CODE });
    }
  }

  // Rabais → lignes de remise négatives. La promotion « 2e produit » est TAXABLE : c'est un
  // rabais appliqué AVANT taxes (WooCommerce répartit alors la baisse de taxe sur les
  // articles). Le rabais client carte-cadeau reste hors taxes comme avant.
  const fee_lines: Array<{ name: string; total: string; tax_status: string }> = [];
  if (gcDiscount > 0) {
    fee_lines.push({ name: 'Rabais client carte-cadeau', total: (-gcDiscount).toFixed(2), tax_status: 'none' });
  }
  if (promoDiscount > 0) {
    fee_lines.push({ name: `Promotion ${PROMO_DEUXIEME_NOM}`, total: (-promoDiscount).toFixed(2), tax_status: 'taxable' });
  }

  // ── Carte-cadeau (paiement) ─────────────────────────────────────────────────
  // Le client paie une partie (ou la totalité) de sa commande avec une carte-cadeau
  // PW. On la valide ICI (fail-closed : si l'API PW est injoignable, on refuse la
  // commande plutôt que d'ignorer silencieusement la carte). Le montant appliqué est
  // calculé APRÈS le total autoritatif WooCommerce (taxes + livraison incluses),
  // comme de l'argent comptant — puis la carte est débitée seulement après paiement.
  let giftCard: { id: string; number: string; balance: number } | null = null;
  const giftInput = (body.giftCardNumber || '').trim();
  if (giftInput) {
    const number = normalizeGiftCardNumber(giftInput);
    if (!number) {
      return NextResponse.json({ error: 'Numéro de carte-cadeau invalide.' }, { status: 400 });
    }
    if (hub) {
      const lue = await carteLire(number);
      if (lue.type === 'panne') {
        return NextResponse.json(
          { error: 'Impossible de vérifier la carte-cadeau pour le moment. Réessayez ou retirez-la.' },
          { status: 502 },
        );
      }
      const refus = lue.type === 'refus' ? CARTE_INTROUVABLE : carteRefusee(lue.carte)?.erreur;
      if (lue.type === 'refus' || refus) return NextResponse.json({ error: refus }, { status: 400 });
      // Le montant et l'identifiant viennent de la réservation, une fois le total connu.
      giftCard = { id: '', number: lue.carte.numero, balance: 0 };
    } else {
      const card = await fetchGiftCardByNumber(number);
      if (card === undefined) {
        return NextResponse.json(
          { error: 'Impossible de vérifier la carte-cadeau pour le moment. Réessayez ou retirez-la.' },
          { status: 502 },
        );
      }
      if (card === null || !card.active) {
        return NextResponse.json({ error: 'Cette carte-cadeau est introuvable ou désactivée.' }, { status: 400 });
      }
      if (isExpired(card)) {
        return NextResponse.json({ error: 'Cette carte-cadeau est expirée.' }, { status: 400 });
      }
      if (card.balance <= 0) {
        return NextResponse.json({ error: 'Le solde de cette carte-cadeau est épuisé.' }, { status: 400 });
      }
      giftCard = { id: card.id, number: card.number, balance: card.balance };
    }
  }

  // Rattache la commande au compte client WordPress s'il en existe un pour ce
  // courriel : le paramètre `search` des commandes étant ignoré par la boutique,
  // `orders?customer=id` est le seul filtre fiable pour l'historique de l'espace
  // client — chaque commande rattachée ici le rend pérenne. Non bloquant.
  let wpCustomerId = 0;
  try {
    const cRes = await fetch(wc(`/customers?email=${encodeURIComponent(billingEmail)}&per_page=1`));
    if (cRes.ok) {
      const customers: Array<{ id: number; email?: string }> = await cRes.json();
      const cust = Array.isArray(customers)
        ? customers.find((c) => (c.email || '').toLowerCase() === billingEmail.toLowerCase())
        : undefined;
      if (cust) wpCustomerId = cust.id;
    }
  } catch { /* commande invité */ }

  // Cueillette en clinique : mode d'expédition dédié (visible dans l'admin, le bon de
  // préparation et les courriels) + meta lue par le snippet WordPress des courriels.
  const pickup = body.pickup === true;
  const provider = resolveProvider(process.env.PAYMENT_PROVIDER);
  if (pickup) metas.unshift({ key: PICKUP_META_KEY, value: 'yes' });

  const orderData: Record<string, unknown> = {
    status: 'pending',
    currency: 'CAD',
    ...paymentMethodFor(provider),
    ...(wpCustomerId ? { customer_id: wpCustomerId } : {}),
    billing: body.billing ?? {},
    shipping: body.shipping ?? {},
    line_items: lignesCommande,
    customer_note: body.customer_note ?? '',
    ...(coupon_lines.length ? { coupon_lines } : {}),
    ...(fee_lines.length ? { fee_lines } : {}),
    ...(pickup ? { shipping_lines: [{ method_id: 'local_pickup', method_title: PICKUP_SHIPPING_TITLE, total: '0.00' }] } : {}),
    ...(metas.length ? { meta_data: metas } : {}),
  };

  // En mode Hub, WooCommerce ne connaît pas le code : une erreur de sa part n'en vient jamais.
  const appliedCoupon = applyUserCoupon && !hub ? userCoupon : null;
  const productIds = line_items.map((i) => i.product_id);
  let createdOrderId: number | null = null;

  try {
    const res = await fetch(wc('/orders'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderData),
    });
    if (!res.ok) {
      // Message brut journalisé côté serveur (logs Netlify) ; le client reçoit une
      // version lisible — jamais la page HTML d'erreur de WordPress.
      const raw = await res.text().catch(() => '');
      const { detail, customer } = describeWcError(res.status, raw, appliedCoupon);
      console.error(
        `[CREATE-ORDER] Création refusée par WooCommerce — ${detail} — courriel: ${billingEmail} — code promo: ${appliedCoupon ?? '(aucun)'} — produits: ${productIds.join(',')}`,
      );
      // La commande a pu être enregistrée avant l'erreur (plantage WordPress, coupon
      // rejeté après l'enregistrement) : on l'annule, avec la cause en note, pour ne
      // pas laisser d'orpheline « en attente » que le client ne pourra jamais payer.
      const orphans = await findOrphanOrderIds(startedAtMs, billingEmail, productIds);
      for (const id of orphans) {
        await cancelOrderWithNote(
          id,
          `Création de commande échouée sur le site (le client n’a pas pu payer) — ${detail}. Code promo : ${appliedCoupon ?? 'aucun'}. Commande annulée automatiquement.`,
        );
      }
      if (orphans.length) console.error(`[CREATE-ORDER] Commande(s) orpheline(s) annulée(s) : ${orphans.join(', ')}`);
      return NextResponse.json({ error: customer }, { status: 502 });
    }
    let order = await res.json();
    createdOrderId = Number(order?.id) || null;

    // Trace dans l'admin WooCommerce de la promotion appliquée (non bloquant).
    if (promoNote) {
      await fetch(wc(`/orders/${order.id}/notes`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: promoNote, customer_note: false }),
      }).catch(() => { /* non bloquant */ });
    }

    // Frais de livraison : 15 $ pour les commandes de 100 $ et moins (valeur marchande
    // nette = total autoritatif − taxes, donc après rabais et hors livraison). Gratuite
    // au-delà. On se base sur le total recalculé par WooCommerce — jamais sur une valeur
    // venue du navigateur — puis on ajoute une ligne taxable et on laisse WooCommerce
    // recalculer total + taxes. En cas d'échec, on garde la commande sans frais plutôt
    // que de tout faire échouer.
    try {
      // Base des frais = valeur marchande nette des PRODUITS PHYSIQUES seulement (après
      // rabais, hors taxes). Les produits numériques (carte-cadeau, suivis) sont exclus :
      // ils ne génèrent pas de frais et ne comptent pas dans le seuil de livraison gratuite.
      // Ex. produit 32 $ + carte-cadeau 100 $ → base = 32 $ (≤ 100) → frais 15 $.
      const digitalIds = await fetchDigitalProductIds();
      const lines: Array<{ product_id?: number; total?: string }> = Array.isArray(order.line_items) ? order.line_items : [];
      // La promotion « 2e produit » est une ligne de remise (pas un rabais de ligne) : on
      // retire sa part PHYSIQUE de la base pour que les frais soient calculés après rabais.
      const physicalNet = Math.max(0, lines
        .filter((li) => !digitalIds.has(Number(li.product_id)))
        .reduce((sum, li) => sum + parseFloat(li.total || '0'), 0) - promoPhysicalDiscount);
      // Un code avec « livraison gratuite » (free_shipping) annule les frais — seulement
      // s'il a réellement été appliqué (pas écarté par l'arbitrage « meilleur des deux »).
      // La cueillette en clinique les annule aussi.
      const shipping = pickup || (applyUserCoupon && userFreeShipping) ? 0 : shippingFeeFor(physicalNet);
      if (shipping > 0) {
        const upd = await fetch(wc(`/orders/${order.id}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fee_lines: [{ name: SHIPPING_LABEL, total: shipping.toFixed(2), tax_status: 'taxable' }],
          }),
        });
        if (upd.ok) order = await upd.json();
      }
    } catch { /* on conserve la commande sans frais de livraison */ }

    // Carte-cadeau : PAIEMENT FRACTIONNÉ, comme le fait nativement PW Gift Cards.
    // La commande garde son total et ses taxes COMPLETS (comptabilité intacte) ;
    // c'est le montant encaissé par Moneris qui est réduit du montant de la carte,
    // appliqué en dernier sur le total autoritatif (taxes + livraison incluses),
    // comme de l'argent comptant. NB : une ligne de remise négative ne convient pas —
    // WooCommerce retire proportionnellement les taxes de tout frais négatif.
    // Le montant est tracé en meta (lu au moment du débit, après paiement approuvé)
    // + une note visible dans l'admin. Fail-closed : si la meta ne peut pas être
    // écrite, la route de paiement chargerait le total complet — on annule plutôt.
    let giftCardApplied = 0;
    const codeApplique = applyUserCoupon && codeHub ? codeHub.nom : undefined;
    if (hub && (codeApplique || giftCard)) {
      // Le Hub réserve la carte et le code pour cette commande, sur le total final. Sans
      // réservation, on ne laisse pas payer : la carte ou le code sert peut-être ailleurs.
      const totalCents = Math.round((parseFloat(order.total) || 0) * 100);
      const reservation = await reserver({
        commande: order.id,
        courriel: billingEmail,
        total_cents: totalCents,
        ...(codeApplique ? { code: codeApplique } : {}),
        ...(giftCard && totalCents > 0 ? { carte: giftCard.number } : {}),
      });
      if (reservation.type !== 'ok') {
        const refusee = reservation.type === 'refus';
        await cancelOrderWithNote(
          order.id,
          `${refusee ? `Réservation refusée par NEO Hub (${reservation.motif})` : 'NEO Hub n’a pas répondu à la réservation'} : ${[giftCard && `carte-cadeau ${masquer(giftCard.number)}`, codeApplique && `code promo ${codeApplique}`].filter(Boolean).join(', ')}. Commande annulée automatiquement ; le client a été invité à réessayer.`,
        );
        return NextResponse.json(
          { error: reservation.type === 'refus' ? reservation.erreur : 'Impossible de réserver ta carte-cadeau ou ton code promo pour le moment. Réessaie dans un instant.' },
          { status: refusee ? 409 : 502 },
        );
      }
      giftCard = reservation.carte && { id: reservation.carte.id, number: reservation.carte.numero, balance: reservation.carte.montant_cents / 100 };
    }
    if (giftCard) {
      const numeroNote = hub ? masquer(giftCard.number) : giftCard.number;
      const currentTotal = parseFloat(order.total) || 0;
      giftCardApplied = Math.round(Math.min(giftCard.balance, currentTotal) * 100) / 100;
      if (giftCardApplied > 0) {
        const upd = await fetch(wc(`/orders/${order.id}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            meta_data: [
              { key: GC_META_NUMBER, value: giftCard.number },
              { key: GC_META_ID, value: giftCard.id },
              { key: GC_META_AMOUNT, value: giftCardApplied.toFixed(2) },
            ],
          }),
        }).catch(() => null);
        if (!upd || !upd.ok) {
          console.error(`[CREATE-ORDER] Meta carte-cadeau non écrites sur #${order.id} — HTTP ${upd?.status ?? 'réseau'}`);
          await cancelOrderWithNote(
            order.id,
            `Carte-cadeau ${numeroNote} : impossible d’enregistrer le montant appliqué (HTTP ${upd?.status ?? 'réseau'}). Commande annulée automatiquement ; le client a été invité à réessayer.`,
          );
          return NextResponse.json(
            { error: 'Impossible d’appliquer la carte-cadeau. Réessayez ou retirez-la.' },
            { status: 502 },
          );
        }
        order = await upd.json();
        // Note visible dans l'admin WooCommerce (non bloquante).
        await fetch(wc(`/orders/${order.id}/notes`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            note: `Carte-cadeau ${numeroNote} appliquée : ${giftCardApplied.toFixed(2)} $ sur le total de ${order.total} $. Le reste (${(parseFloat(order.total) - giftCardApplied).toFixed(2)} $) est encaissé par ${hub ? paymentMethodFor(provider).payment_method_title : provider === 'stripe' ? 'Stripe' : 'Moneris'} ; la carte est débitée automatiquement au paiement.`,
            customer_note: false,
          }),
        }).catch(() => { /* non bloquant */ });
      }
    }

    return NextResponse.json({
      orderId: order.id,
      // Montant À PAYER par le client (total autoritatif WooCommerce − carte-cadeau).
      total: Math.round((parseFloat(order.total) - giftCardApplied) * 100) / 100,
      discountTotal: parseFloat(order.discount_total || '0'),
      giftCardApplied,
      isClient,
    });
  } catch (err) {
    // Panne réseau / délai dépassé / réponse illisible : le client n'obtient pas de
    // numéro de commande, donc une commande déjà créée ne sera jamais payée.
    const reason = err instanceof Error ? err.message : String(err);
    console.error(`[CREATE-ORDER] Exception — ${reason} — courriel: ${billingEmail} — commande: ${createdOrderId ?? '(inconnue)'}`);
    const ids = createdOrderId ? [createdOrderId] : await findOrphanOrderIds(startedAtMs, billingEmail, productIds);
    for (const id of ids) {
      await cancelOrderWithNote(
        id,
        `Création de commande interrompue sur le site (le client n’a pas pu payer) — ${reason}. Commande annulée automatiquement.`,
      );
    }
    return NextResponse.json(
      { error: 'Ta commande n’a pas pu être créée à cause d’une erreur de notre côté. Réessaie dans un instant, ou écris-nous à info@neoperformance.ca.' },
      { status: 502 }
    );
  }
}
