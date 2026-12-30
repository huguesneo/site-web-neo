/**
 * Payer une commande quand NEO Hub tient les cartes-cadeaux et les codes promo :
 * tenir juste avant, confirmer juste après, créer les cartes achetées.
 *
 * Après le paiement, l'argent est encaissé : rien ici ne lève d'erreur. Ce qui rate est
 * marqué sur la commande, et le Hub (ou le prochain passage) le reprend. Tout peut être
 * refait, même en même temps : le Hub débite une fois et rend toujours les mêmes cartes.
 */
import { GIFT_CARD_PRODUCT_ID } from '../../constants';
import { GC_META_DEBITED, readGiftCardMeta } from '../gift-card';
import { cancelOrderWithNote } from '../order-notes';
import { paidStatusFor } from '../paid-status';
import { wc } from '../payments/wc';
import { caisseActive, cartesAchat, confirmer, tenir, type CarteVoulue, type Refus } from './caisse';
import { lireValeursCartes, masquer, META_CODE, META_CREEES, META_NUMERO, META_VALEUR } from './commande';

type Meta = { id?: number; key: string; value: unknown };
type Ligne = { id: number; product_id: number; variation_id?: number; quantity: number; meta_data?: Meta[] };
type Commande = Record<string, unknown>;
type Id = string | number;

const A_REPRENDRE = 'A-REPRENDRE';

const lireMeta = (porteur: unknown, cle: string) =>
  String(((porteur as { meta_data?: Meta[] }).meta_data ?? []).find((m) => m.key === cle)?.value ?? '');

async function ecrire(orderId: Id, corps: object): Promise<Commande | null> {
  const res = await fetch(wc(`/orders/${encodeURIComponent(String(orderId))}`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  }).catch(() => null);
  return res?.ok ? res.json().catch(() => null) : null;
}

/** Ce que la commande doit au Hub : la carte (métas de la commande) ou le code. null = rien. */
function aRegler(orderId: Id, order: Commande) {
  const gc = readGiftCardMeta(order as { meta_data?: Array<{ key: string; value: unknown }> });
  if (!gc && !lireMeta(order, META_CODE)) return null;
  return { commande: Number(orderId), ...(gc ? { carte: gc.number, carte_cents: Math.round(gc.amount * 100) } : {}) };
}

/** Refus du Hub avant paiement : rien n'est encaissé, la commande est annulée et relâchée. */
async function annulerRefusee(orderId: Id, carte: string | undefined, refus: Refus) {
  await cancelOrderWithNote(
    orderId,
    `Paiement non tenté : refusé par NEO Hub (${refus.motif})${carte ? `, carte-cadeau ${masquer(carte)}` : ''}. Commande annulée automatiquement.`,
  );
  return { ok: false as const, status: 402, error: refus.erreur };
}

/** Juste avant de payer : la carte et le code sont-ils encore bons ? Prolonge la réservation. */
export async function tenirCommande(orderId: Id, order: Commande): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const du = aRegler(orderId, order);
  if (!du) return { ok: true };
  const r = await tenir(du);
  if (r.type === 'ok') return { ok: true };
  if (r.type === 'refus') return annulerRefusee(orderId, du.carte, r);
  return { ok: false, status: 502, error: `Impossible de vérifier ${du.carte ? 'la carte-cadeau' : 'le code promo'}. Réessayez dans un instant.` };
}

/** Débit de la carte et utilisation du code, une fois l'argent encaissé. Rend la valeur de la méta, ou null si rien n'est dû. */
async function confirmerPayee(orderId: Id, order: Commande): Promise<string | null> {
  const du = aRegler(orderId, order);
  if (!du) return null;
  const r = await confirmer({ ...du, courriel: courrielDe(order) });
  if (r.type === 'ok') return 'yes';
  if (r.type === 'refus' && r.motif === 'carte_introuvable') {
    console.error(`[GIFT-CARD] Débit ÉCHOUÉ pour la commande #${orderId} : carte introuvable dans NEO Hub. À débiter manuellement.`);
    return 'ECHEC-A-DEBITER-MANUELLEMENT';
  }
  return A_REPRENDRE;
}

const facturation = (order: Commande) => (order.billing ?? {}) as { email?: string; first_name?: string; last_name?: string };
const courrielDe = (order: Commande) => String(facturation(order).email ?? '');

const numerosDe = (l: Ligne) => [...new Set((l.meta_data ?? []).filter((m) => m.key === META_NUMERO && m.value).map((m) => String(m.value)))];
/** Lignes de cartes achetées qui n'ont pas encore tous leurs numéros. « yes » : l'extension de WordPress les a créées. */
const lignesSansCarte = (order: Commande) =>
  (Array.isArray(order.line_items) ? (order.line_items as Ligne[]) : []).filter(
    (l) => Number(l.product_id) === GIFT_CARD_PRODUCT_ID && lireMeta(l, META_CREEES) !== 'yes' && numerosDe(l).length < l.quantity,
  );

async function relire(orderId: Id): Promise<Commande | null> {
  const res = await fetch(wc(`/orders/${encodeURIComponent(String(orderId))}`), { cache: 'no-store' }).catch(() => null);
  return res?.ok ? res.json().catch(() => null) : null;
}

/**
 * Crée dans le Hub les cartes achetées et écrit leurs numéros sur la commande. Vrai si
 * chaque ligne a tous ses numéros. À faire AVANT « completed » : sinon l'extension de
 * WordPress pourrait en créer d'autres.
 */
async function creerCartesAchetees(orderId: Id, order: Commande): Promise<boolean> {
  const lignes = lignesSansCarte(order);
  if (!lignes.length) return true;

  // Valeur écrite à la création de la commande ; absente avant la bascule, on la lit dans la variante.
  const parVariante = lignes.every((l) => Number(lireMeta(l, META_VALEUR)) > 0) ? null : await lireValeursCartes();
  const cartes: CarteVoulue[] = lignes.flatMap((l) => {
    const montant_cents = Number(lireMeta(l, META_VALEUR)) || (parVariante?.get(Number(l.variation_id)) ?? 0) * 100;
    return Array.from({ length: l.quantity }, (_, i) => ({ ligne: l.id, rang: i + 1, montant_cents }));
  });
  if (cartes.some((c) => !(c.montant_cents > 0))) {
    console.error(`[CAISSE] Commande #${orderId} : valeur d'une carte-cadeau achetée inconnue.`);
    return false;
  }
  // Commande d'avant la bascule : la marquer d'abord. Si la suite rate, WordPress ne crée pas
  // la carte de son côté et la reprise du Hub, qui lit ces deux métas, trouve la ligne.
  const aMarquer = lignes.filter((l) => lireMeta(l, META_CREEES) !== 'hub' || !lireMeta(l, META_VALEUR));
  if (aMarquer.length) {
    const marquee = await ecrire(orderId, {
      line_items: aMarquer.map((l) => ({
        id: l.id,
        meta_data: [
          { key: META_CREEES, value: 'hub' },
          { key: META_VALEUR, value: String(cartes.find((c) => c.ligne === l.id)!.montant_cents) },
        ],
      })),
    });
    if (!marquee) return false;
  }
  const { email, first_name, last_name } = facturation(order);
  const nom = `${first_name ?? ''} ${last_name ?? ''}`.trim();
  const r = await cartesAchat({ commande: Number(orderId), courriel: String(email ?? ''), ...(nom ? { nom } : {}), cartes });
  if (r.type !== 'ok') return false;

  // Relue juste avant d'écrire : l'autre confirmation a pu finir pendant l'appel au Hub.
  const reste = lignesSansCarte((await relire(orderId)) ?? order).map((l) => ({
    ligne: l,
    absents: r.cartes.filter((c) => c.ligne === l.id && !numerosDe(l).includes(c.numero)),
  }));
  if (!reste.length) return true;

  // WooCommerce ne garde qu'une méta par nom quand on n'en donne pas l'`id`. Pour plusieurs
  // cartes sur une ligne : un nom de passage par carte, puis on renomme chacune par son `id`.
  const passage = (rang: number) => `_neo_carte_${rang}`;
  let ecrite = await ecrire(orderId, {
    line_items: reste.map(({ ligne, absents }) => ({
      id: ligne.id,
      meta_data: absents.map((c) => ({ key: ligne.quantity > 1 ? passage(c.rang) : META_NUMERO, value: c.numero })),
    })),
  });
  const plusieurs = reste.filter(({ ligne }) => ligne.quantity > 1);
  if (ecrite && plusieurs.length) {
    const ecrites = ecrite.line_items as Ligne[];
    ecrite = await ecrire(orderId, {
      line_items: plusieurs.map(({ ligne, absents }) => ({
        id: ligne.id,
        meta_data: absents.flatMap((c) => {
          const m = ecrites.find((l) => l.id === ligne.id)?.meta_data?.find((x) => x.key === passage(c.rang));
          return m?.id ? [{ id: m.id, key: META_NUMERO, value: c.numero }] : [];
        }),
      })),
    });
  }
  return !!ecrite && lignesSansCarte(ecrite).length === 0;
}

export const NOTE_CARTES_EN_ATTENTE =
  'La carte-cadeau achetée n’a pas pu être créée tout de suite. NEO Hub la crée dans les prochaines minutes ; d’ici là, laisser la commande « En cours ».';

/** Payée, juste avant le statut : débit et cartes achetées. Les métas partent avec le statut payé. */
export async function reglerDansLeHub(orderId: Id, order: Commande): Promise<{ metas: Array<{ key: string; value: string }>; cartesPretes: boolean }> {
  const debit = lireMeta(order, GC_META_DEBITED) === 'yes' ? null : await confirmerPayee(orderId, order);
  return { metas: debit ? [{ key: GC_META_DEBITED, value: debit }] : [], cartesPretes: await creerCartesAchetees(orderId, order).catch(() => false) };
}

/** Commande entièrement payée par la carte : débit seulement si le solde y est encore. */
export async function debiterPourTout(orderId: Id, order: Commande): Promise<{ ok: true } | { ok: false; status: number; error: string; incertain?: boolean }> {
  const du = aRegler(orderId, order)!;
  const demander = () => confirmer({ ...du, courriel: courrielDe(order), strict: true });
  let r = await demander();
  // Sans réponse, le débit a peut-être eu lieu : on redemande, le Hub ne débite jamais deux fois.
  if (r.type === 'panne') r = await demander();
  if (r.type === 'ok') return { ok: true };
  if (r.type === 'refus') return annulerRefusee(orderId, du.carte, r);
  return { ok: false, status: 502, error: 'La carte-cadeau n’a pas pu être débitée pour le moment. Réessaie dans un instant.', incertain: true };
}

/**
 * Commande déjà payée : reprend seulement ce qui est resté en plan (débit A-REPRENDRE,
 * ligne « hub » sans numéro). Une commande remboursée ou annulée n'est jamais touchée.
 */
export async function reprendreCommandePayee(orderId: Id, order: Commande): Promise<void> {
  if (!caisseActive() || (order.status !== 'processing' && order.status !== 'completed')) return;
  if (lireMeta(order, GC_META_DEBITED) === A_REPRENDRE) {
    const debit = await confirmerPayee(orderId, order);
    if (debit && debit !== A_REPRENDRE) await ecrire(orderId, { meta_data: [{ key: GC_META_DEBITED, value: debit }] });
  }
  const enPlan = lignesSansCarte(order);
  if (!enPlan.some((l) => lireMeta(l, META_CREEES) === 'hub')) return;
  const pretes = await creerCartesAchetees(orderId, order).catch(() => false);
  if (pretes && order.status === 'processing' && paidStatusFor(order.line_items) === 'completed') await ecrire(orderId, { status: 'completed' });
}

