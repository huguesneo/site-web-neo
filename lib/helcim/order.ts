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
export const transactionMismatch = (order: WcOrder, orderId: string | number, tx: HelcimTransaction): string | null =>
  ecartTransaction(tx, orderId, expectedCardCents(order));

/** Sans montant attendu, les mêmes contrôles sauf le montant (NEO Hub le vérifie lui-même). */
export function ecartTransaction(tx: HelcimTransaction, orderId: string | number, attendu?: number): string | null {
  if (!isApproved(tx)) return `transaction non approuvée (${tx.status ?? '?'} / ${tx.type ?? '?'})`;
  if (String(tx.currency ?? '').toUpperCase() !== 'CAD') return `devise ${tx.currency}`;
  if (attendu !== undefined && txCents(tx) !== attendu) return `montant ${(txCents(tx) / 100).toFixed(2)} $ au lieu de ${(attendu / 100).toFixed(2)} $`;
  if (tx.invoiceNumber && orderIdFromInvoice(tx.invoiceNumber) !== String(orderId)) return `facture ${tx.invoiceNumber}`;
  return null;
}

/** Code client Helcim d'une commande : un nouveau par commande, donc jamais déjà pris. */
export const customerCodeFor = (orderId: string | number) => `NEO-C${orderId}`;

const COUNTRY3: Record<string, string> = { CA: 'CAN', US: 'USA' };

/** Téléphone en 10 chiffres (indicatif 1 retiré), sinon undefined. */
function phone10(raw: unknown): string | undefined {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return d.length === 10 ? d : undefined;
}

/**
 * customerRequest de HelcimPay.js bâti sur l'adresse de facturation de la
 * commande, pour que la fenêtre Helcim arrive avec l'adresse déjà remplie.
 * undefined si le nom, la rue ou le code postal manque : Helcim la demandera.
 */
export function customerRequestFor(order: { billing?: Record<string, unknown> }, orderId: string | number) {
  const b = order.billing ?? {};
  const s = (k: string) => String(b[k] ?? '').trim();
  const name = `${s('first_name')} ${s('last_name')}`.trim();
  const street1 = s('address_1');
  const postalCode = s('postcode');
  if (!name || !street1 || !postalCode) return undefined;
  const tel = phone10(b.phone);
  const country = COUNTRY3[s('country').toUpperCase()];
  const billingAddress: Record<string, string> = { name, street1, postalCode };
  if (s('address_2')) billingAddress.street2 = s('address_2');
  if (s('city')) billingAddress.city = s('city');
  if (s('state')) billingAddress.province = s('state');
  if (country) billingAddress.country = country;
  if (tel) billingAddress.phone = tel;
  if (s('email')) billingAddress.email = s('email');
  return { customerCode: customerCodeFor(orderId), contactName: name, ...(tel ? { cellPhone: tel } : {}), billingAddress };
}
