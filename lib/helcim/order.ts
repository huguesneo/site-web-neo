import { wc, expectedCardCents, type WcOrder } from '../payments/finalize';
import { isApproved, orderIdFromInvoice, txCents, type HelcimTransaction } from './server';

/** Métas privées de la commande WooCommerce pour HelcimPay.js (jamais renvoyées au navigateur). */
export const HELCIM_META = {
  secret: '_neo_helcim_secret',
  checkout: '_neo_helcim_checkout',
  cents: '_neo_helcim_cents',
} as const;

export function readMeta(order: WcOrder, key: string): string | undefined {
  const list = (order as { meta_data?: Array<{ key: string; value: unknown }> }).meta_data ?? [];
  const v = list.find((m) => m.key === key)?.value;
  return v === undefined || v === null ? undefined : String(v);
}

export async function writeMeta(orderId: string | number, entries: Record<string, string>): Promise<boolean> {
  const res = await fetch(wc(`/orders/${encodeURIComponent(String(orderId))}`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meta_data: Object.entries(entries).map(([key, value]) => ({ key, value })) }),
  }).catch(() => null);
  return !!res && res.ok;
}

export function isPaidOrder(order: WcOrder): boolean {
  return !!(order?.date_paid || order?.status === 'processing' || order?.status === 'completed');
}

/**
 * Vérifie qu'une transaction Helcim paie bien cette commande : approuvée, achat,
 * CAD, montant attendu (total − carte-cadeau) et, si présent, numéro NEO-<id>.
 * Renvoie la raison du refus, ou null si tout concorde.
 */
export function transactionMismatch(order: WcOrder, orderId: string | number, tx: HelcimTransaction): string | null {
  if (!isApproved(tx)) return `transaction non approuvée (${tx.status ?? '?'} / ${tx.type ?? '?'})`;
  if (String(tx.currency ?? '').toUpperCase() !== 'CAD') return `devise ${tx.currency}`;
  const expected = expectedCardCents(order);
  if (txCents(tx) !== expected) return `montant ${(txCents(tx) / 100).toFixed(2)} $ au lieu de ${(expected / 100).toFixed(2)} $`;
  if (tx.invoiceNumber && orderIdFromInvoice(tx.invoiceNumber) !== String(orderId)) return `facture ${tx.invoiceNumber}`;
  return null;
}
