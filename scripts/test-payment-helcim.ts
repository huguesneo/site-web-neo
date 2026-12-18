export {};
/*
 * Tests du client serveur Helcim (hash, signature webhook, utilitaires).
 * Lancer : npx tsx scripts/test-payment-helcim.ts
 */
import { createHash, createHmac } from 'node:crypto';

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}`, detail !== undefined ? JSON.stringify(detail) : ''); }
}

import * as h from '../lib/helcim/server';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

console.log('asciiJson');
check('accents échappés', h.asciiJson({ n: 'Hélène' }) === '{"n":"H\\u00e9l\\u00e8ne"}', h.asciiJson({ n: 'Hélène' }));
check('DEL non échappé (comme PHP)', h.asciiJson({ a: '\u007f' }) === '{"a":"\u007f"}');
check('ASCII inchangé', h.asciiJson({ a: '100.00', b: 1 }) === '{"a":"100.00","b":1}');

console.log('validateHash');
const data = { transactionId: '17701631', status: 'APPROVED', amount: '100.00', currency: 'CAD', cardHolderName: 'Hélène Côté', invoiceNumber: 'NEO-9' };
const good = sha(h.asciiJson(data) + 'sec');
check('hash valide avec accents', h.validateHash(data, good, 'sec') === true);
const slash = { ...data, dateCreated: '2026/02/04' };
const phpHash = sha(h.asciiJson(slash).replace(/\//g, '\\/') + 'sec');
check('barre oblique échappée façon PHP', h.validateHash(slash, phpHash, 'sec') === true);
check('mauvais secret', h.validateHash(data, good, 'autre') === false);
check('données modifiées', h.validateHash({ ...data, amount: '1.00' }, good, 'sec') === false);
check('hash de mauvaise longueur', h.validateHash(data, 'abc', 'sec') === false);
check('hash non chaîne', h.validateHash(data, undefined as unknown as string, 'sec') === false);

console.log('verifyWebhookSignature');
const token = Buffer.from('cle-test').toString('base64');
const body = '{"id":"25764674","type":"cardTransaction"}';
const sig = createHmac('sha256', Buffer.from(token, 'base64')).update(`msg_1.1716412291.${body}`).digest('base64');
const hdr = { id: 'msg_1', timestamp: '1716412291', signature: `v2,xxx v1,${sig}` };
check('signature valide (liste)', h.verifyWebhookSignature(hdr, body, token) === true);
check('corps modifié', h.verifyWebhookSignature(hdr, body + ' ', token) === false);
check('mauvais token', h.verifyWebhookSignature(hdr, body, Buffer.from('autre').toString('base64')) === false);
check('en-têtes absents', h.verifyWebhookSignature({ id: null, timestamp: null, signature: null }, body, token) === false);

console.log('utilitaires');
const tx = { transactionId: '1', status: 'APPROVED', type: 'purchase', amount: '100.00', currency: 'CAD' };
check('approuvé', h.isApproved(tx) === true);
check('approuvé en minuscules', h.isApproved({ ...tx, status: 'approved' }) === true);
check('refusé', h.isApproved({ ...tx, status: 'DECLINED' }) === false);
check('remboursement', h.isApproved({ ...tx, type: 'refund' }) === false);
check('txCents chaîne', h.txCents({ ...tx, amount: '100.00' }) === 10000);
check('txCents nombre', h.txCents({ ...tx, amount: 12.3 }) === 1230);
check('NEO-42', h.orderIdFromInvoice('NEO-42') === '42');
check('INV0001', h.orderIdFromInvoice('INV0001') === null);
check('undefined', h.orderIdFromInvoice(undefined) === null);
check('invoiceFor', h.invoiceFor(9) === 'NEO-9');

console.log('HelcimError');
const he = new h.HelcimError(403, 'Forbidden');
check('statut exposé', he.status === 403 && he instanceof Error);

console.log('getHelcim');
const prev = process.env.HELCIM_API_TOKEN; delete process.env.HELCIM_API_TOKEN;
let threw = false; try { h.getHelcim(); } catch { threw = true; }
check('jeton manquant → erreur', threw);
if (prev) process.env.HELCIM_API_TOKEN = prev;

if (failures) { console.error(`\n${failures} échec(s)`); process.exit(1); }
console.log('\nTout est vert.');
