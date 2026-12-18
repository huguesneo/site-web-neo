import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Client serveur Helcim (HelcimPay.js). Le jeton API et le secretToken ne
 * quittent jamais le serveur.
 */

const API = 'https://api.helcim.com/v2';

export type HelcimTransaction = {
  transactionId: string;
  status: string;
  type: string;
  amount: string | number;
  currency: string;
  approvalCode?: string;
  invoiceNumber?: string;
};

export type HelcimApi = {
  initialize(body: Record<string, unknown>): Promise<{ checkoutToken: string; secretToken: string }>;
  getCardTransaction(id: string): Promise<HelcimTransaction>;
};

/** JSON.stringify avec les caractères non ASCII échappés en \uXXXX, comme Helcim pour son hash. */
export function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Vérifie le hash d'une réponse HelcimPay.js : sha256(asciiJson(data) + secretToken). */
export function validateHash(data: unknown, hash: string, secretToken: string): boolean {
  if (typeof hash !== 'string' || !secretToken) return false;
  const mine = createHash('sha256').update(asciiJson(data) + secretToken).digest('hex');
  return safeEqual(mine, hash.toLowerCase());
}

/** Vérifie la signature HMAC-SHA256 d'un webhook Helcim (en-tête « v1,<base64> », liste séparée par des espaces). */
export function verifyWebhookSignature(
  h: { id: string | null; timestamp: string | null; signature: string | null },
  rawBody: string,
  verifierToken: string,
): boolean {
  if (!h.id || !h.timestamp || !h.signature || !verifierToken) return false;
  const expected = createHmac('sha256', Buffer.from(verifierToken, 'base64'))
    .update(`${h.id}.${h.timestamp}.${rawBody}`)
    .digest('base64');
  return h.signature.split(' ').some((part) => {
    const [version, sig] = part.split(',');
    return version === 'v1' && typeof sig === 'string' && safeEqual(sig, expected);
  });
}

export function isApproved(tx: HelcimTransaction): boolean {
  return String(tx.status ?? '').toUpperCase() === 'APPROVED' && tx.type === 'purchase';
}

export function txCents(tx: HelcimTransaction): number {
  return Math.round(Number(tx.amount) * 100);
}

export function invoiceFor(orderId: string | number): string {
  return 'NEO-' + orderId;
}

export function orderIdFromInvoice(invoiceNumber: string | undefined): string | null {
  const m = /^NEO-(\d+)$/.exec(invoiceNumber ?? '');
  return m ? m[1] : null;
}

let override: HelcimApi | null = null;
export function setHelcimForTests(api: HelcimApi | null) { override = api; }

export function getHelcim(): HelcimApi {
  if (override) return override;
  const token = process.env.HELCIM_API_TOKEN;
  if (!token) throw new Error('HELCIM_API_TOKEN manquant');
  const headers = { accept: 'application/json', 'content-type': 'application/json', 'api-token': token };
  async function call<T>(path: string, init: RequestInit): Promise<T> {
    const res = await fetch(API + path, { ...init, headers, cache: 'no-store' });
    const text = await res.text();
    if (!res.ok) throw new Error(`Helcim ${res.status} ${text.slice(0, 300)}`);
    return JSON.parse(text) as T;
  }
  return {
    initialize: (body) => call('/helcim-pay/initialize', { method: 'POST', body: JSON.stringify(body) }),
    getCardTransaction: (id) => call(`/card-transactions/${encodeURIComponent(id)}`, { method: 'GET' }),
  };
}
