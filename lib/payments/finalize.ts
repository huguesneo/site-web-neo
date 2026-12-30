/**
 * Helpers serveur partagés par les paiements Moneris et Stripe : lecture
 * autoritative de la commande WooCommerce, préparation de la carte-cadeau
 * (paiement fractionné) et finalisation d'une commande payée.
 * Code déplacé tel quel depuis app/api/moneris/payment/route.ts.
 */
import { fetchGiftCardByNumber, adjustGiftCardBalance, readGiftCardMeta, GC_META_DEBITED } from '../gift-card';
import { paidStatusFor } from '../paid-status';
import { addOrderNote, cancelOrderWithNote } from '../order-notes';
import { caisseActive } from '../boutique/caisse';
import { NOTE_CARTES_EN_ATTENTE, reglerDansLeHub, reprendreCommandePayee, tenirCommande } from '../boutique/paiement';
import { wc } from './wc';

export { wc };

export type WcOrder = Record<string, unknown>;
type GiftCardMeta = ReturnType<typeof readGiftCardMeta>;
type MetaOwner = { meta_data?: Array<{ key: string; value: unknown }> };

export function isPaid(order: WcOrder): boolean {
  return !!(order?.date_paid || order?.status === 'processing' || order?.status === 'completed');
}

/**
 * Lit la commande WooCommerce et renvoie le montant AUTORITATIF en cents
 * (prix réels + taxes + rabais, calculés par WooCommerce) + la commande
 * elle-même. Refuse une commande déjà payée. Jamais un montant du client.
 */
export async function getAuthoritativeOrder(orderId: string | number): Promise<{ amountCents: number; order: WcOrder }> {
  const res = await fetch(wc(`/orders/${encodeURIComponent(String(orderId))}`));
  if (!res.ok) throw new Error(`Commande introuvable (${res.status}).`);
  const order = await res.json();

  if (isPaid(order)) throw new Error('Cette commande est déjà payée.');
  const total = parseFloat(order?.total);
  if (!Number.isFinite(total) || total <= 0) throw new Error('Total de commande invalide.');
  return { amountCents: Math.round(total * 100), order };
}

/**
 * Carte-cadeau appliquée à la commande : le montant encaissé par carte =
 * total − carte-cadeau. Revérifie le solde MAINTENANT. La carte n'est débitée
 * qu'APRÈS l'approbation du paiement (voir finalizePaidOrder).
 */
export async function prepareGiftCard(
  orderId: string | number,
  order: WcOrder,
  amountCents: number,
): Promise<{ ok: true; amountCents: number; gc: GiftCardMeta } | { ok: false; status: number; error: string }> {
  const gc = readGiftCardMeta(order as MetaOwner);
  if (gc) {
    amountCents -= Math.round(gc.amount * 100);
    if (amountCents <= 0) {
      return { ok: false, status: 400, error: 'Cette commande est entièrement couverte par la carte-cadeau.' };
    }
  }
  if (caisseActive()) {
    const tenue = await tenirCommande(orderId, order);
    return tenue.ok === false ? tenue : { ok: true, amountCents, gc };
  }
  if (gc && !gc.debited) {
    const card = await fetchGiftCardByNumber(gc.number);
    if (card === undefined) {
      return { ok: false, status: 502, error: 'Impossible de vérifier la carte-cadeau. Réessayez dans un instant.' };
    }
    if (!card || !card.active || card.balance + 0.005 < gc.amount) {
      await cancelOrderWithNote(
        orderId,
        `Paiement non tenté : la carte-cadeau ${gc.number} ne couvre plus ${gc.amount.toFixed(2)} $ (solde actuel : ${card ? card.balance.toFixed(2) : 'introuvable'} $${card && !card.active ? ', carte désactivée' : ''}). Commande annulée automatiquement.`,
      );
      return { ok: false, status: 402, error: 'Le solde de la carte-cadeau a changé depuis l’ajout au panier. Recommence ta commande.' };
    }
  }
  return { ok: true, amountCents, gc };
}

export async function markOrderPaid(
  orderId: string | number,
  transactionId: string,
  status: 'completed' | 'processing',
  providerLabel: string,
  metas: Array<{ key: string; value: string }> = [],
): Promise<boolean> {
  // Le paiement est DÉJÀ encaissé : on ne renvoie jamais d'erreur au client ici.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch(wc(`/orders/${encodeURIComponent(String(orderId))}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, set_paid: true, transaction_id: transactionId, ...(metas.length ? { meta_data: metas } : {}) }),
    }).catch(() => null);
    if (res?.ok) return true;
    console.error(`[${providerLabel.toUpperCase()}] Statut payé NON enregistré sur #${orderId} (essai ${attempt}) — HTTP ${res?.status ?? 'réseau'} — paiement ${transactionId}`);
  }
  await addOrderNote(
    orderId,
    `⚠️ PAIEMENT ${providerLabel.toUpperCase()} APPROUVÉ (${transactionId || 'id inconnu'}) mais le statut de la commande n’a pas pu être mis à jour automatiquement. À passer manuellement en « ${status === 'completed' ? 'Terminée' : 'En cours'} ».`,
  );
  return false;
}

/**
 * Finalise une commande dont le paiement est approuvé : débite la carte-cadeau
 * (une seule fois), marque la commande payée, ajoute la note. Idempotent : si la
 * commande est déjà payée (ex. route de confirmation puis webhook), n'écrit rien.
 * En mode Hub, elle reprend alors seulement ce qui était resté en plan.
 */
export async function finalizePaidOrder(args: {
  orderId: string | number;
  order: WcOrder;
  transactionId: string;
  providerLabel: 'Moneris' | 'Stripe' | 'Helcim';
  amountCents: number;
  detail?: string;
}): Promise<{ alreadyPaid: boolean }> {
  const { orderId, transactionId, providerLabel, amountCents, detail } = args;

  // Relit la commande juste avant d'écrire (autre appel concurrent possible).
  const fresh: WcOrder =
    (await fetch(wc(`/orders/${encodeURIComponent(String(orderId))}`))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)) ?? args.order;
  if (isPaid(fresh)) {
    await reprendreCommandePayee(orderId, fresh);
    return { alreadyPaid: true };
  }
  const noteApprouvee = `Paiement ${providerLabel} approuvé : ${(amountCents / 100).toFixed(2)} $ — paiement ${transactionId || 'id inconnu'}${detail ?? ''}.`;

  if (caisseActive()) {
    const { metas, cartesPretes } = await reglerDansLeHub(orderId, fresh);
    // Un autre appel a pu tout finir entre-temps : ne pas ramener sa commande « completed » en arrière.
    if (!cartesPretes && isPaid((await readOrder(orderId)) ?? {})) return { alreadyPaid: true };
    await markOrderPaid(orderId, transactionId, cartesPretes ? paidStatusFor(fresh.line_items) : 'processing', providerLabel, metas);
    await addOrderNote(orderId, noteApprouvee);
    if (!cartesPretes) await addOrderNote(orderId, NOTE_CARTES_EN_ATTENTE);
    return { alreadyPaid: false };
  }

  // Si le débit échoue malgré le solde vérifié, on n'annule PAS le paiement déjà
  // encaissé : on trace l'échec sur la commande pour correction manuelle.
  const gc = readGiftCardMeta(fresh as MetaOwner);
  if (gc && !gc.debited) {
    const debited = await adjustGiftCardBalance(gc.id, -gc.amount, `Commande #${orderId} — neoperformance.ca`);
    await fetch(wc(`/orders/${encodeURIComponent(String(orderId))}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        meta_data: [{ key: GC_META_DEBITED, value: debited ? 'yes' : 'ECHEC-A-DEBITER-MANUELLEMENT' }],
      }),
    }).catch(() => { /* non bloquant */ });
    if (!debited) {
      console.error(`[GIFT-CARD] Débit ÉCHOUÉ pour la commande #${orderId} — carte ${gc.number}, montant ${gc.amount.toFixed(2)} $. À débiter manuellement.`);
    }
  }

  await markOrderPaid(orderId, transactionId, paidStatusFor(fresh.line_items), providerLabel);
  await addOrderNote(orderId, noteApprouvee);
  return { alreadyPaid: false };
}

/** Montant attendu par carte (cents) pour une commande : total − carte-cadeau. */
export function expectedCardCents(order: WcOrder): number {
  const total = Math.round(parseFloat(String(order?.total)) * 100);
  const gc = readGiftCardMeta(order as MetaOwner);
  return total - (gc ? Math.round(gc.amount * 100) : 0);
}

/** Lit la commande sans la refuser si elle est déjà payée (null si introuvable). */
export async function readOrder(orderId: string | number): Promise<WcOrder | null> {
  const res = await fetch(wc(`/orders/${encodeURIComponent(String(orderId))}`)).catch(() => null);
  return res && res.ok ? res.json() : null;
}
