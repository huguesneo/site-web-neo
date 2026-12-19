export {};
/*
 * Tests des routes Helcim (initialize, confirm, abandon, webhook) avec un faux
 * WooCommerce en mémoire et une fausse API Helcim.
 * Lancer : npx tsx scripts/test-payment-helcim-routes.ts
 */
process.env.WC_URL = 'https://wc.test';
process.env.WC_KEY = 'k';
process.env.WC_SECRET = 's';
process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN = Buffer.from('cle-test').toString('base64');
process.env.HELCIM_WEBHOOK_GRACE_MS = '0';

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}`, detail !== undefined ? JSON.stringify(detail) : ''); }
}

type Order = Record<string, any>;
const log = { paidPuts: 0, notes: [] as string[], giftDebits: 0 };
let order: Order = {};
function resetOrder(extra: Order = {}) {
  log.paidPuts = 0; log.notes = []; log.giftDebits = 0;
  order = { id: 9, status: 'pending', total: '100.00', line_items: [{ product_id: 1 }], meta_data: [], ...extra };
}
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input); const method = init?.method ?? 'GET';
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (url.includes('pimwick')) { log.giftDebits++; return json({}); }
  if (url.includes('/notes')) { log.notes.push(JSON.parse(init.body).note); return json({}); }
  if (method === 'PUT') {
    const b = JSON.parse(init.body);
    if (b.set_paid) { log.paidPuts++; order.status = b.status; order.date_paid = 'x'; }
    else if (b.status === 'cancelled') order.status = 'cancelled';
    if (b.meta_data) for (const m of b.meta_data) order.meta_data = [...order.meta_data.filter((x: any) => x.key !== m.key), m];
    return json(order);
  }
  return json(order);
}) as typeof fetch;

const req = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(url, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }) as any;
const meta = (k: string) => (order.meta_data as any[]).find((m) => m.key === k)?.value;

(async () => {
  const { createHash } = await import('node:crypto');
  const h = await import('../lib/helcim/server');
  const sent: any[] = [];
  let tx: any = {};
  let txError: Error | null = null;
  let initErrors: Error[] = [];
  h.setHelcimForTests({
    initialize: async (b) => { sent.push(b); const e = initErrors.shift(); if (e) throw e; return { checkoutToken: 'chk_1', secretToken: 'SECRET-XYZ' }; },
    getCardTransaction: async () => { if (txError) throw txError; return tx; },
  });
  const init = await import('../app/api/hcm/initialize/route');
  const confirm = await import('../app/api/hcm/confirm/route');
  const abandon = await import('../app/api/hcm/abandon/route');

  const data = (over: any = {}) => ({ transactionId: '777', status: 'APPROVED', type: 'purchase', amount: '100.00', currency: 'CAD', approvalCode: 'T3E3ST', cardHolderName: 'Hélène Côté', invoiceNumber: 'NEO-9', ...over });
  const raw = (d: any, secret = 'SECRET-XYZ') => ({ data: d, hash: createHash('sha256').update(h.asciiJson(d) + secret).digest('hex') });
  const withSecret = (extra: any = {}) => resetOrder({ payment_method: 'helcim', meta_data: [{ key: '_neo_helcim_secret', value: 'SECRET-XYZ' }, { key: '_neo_helcim_checkout', value: 'chk_1' }, { key: '_neo_helcim_cents', value: '10000' }], ...extra });

  console.log('initialize');
  resetOrder({ payment_method: 'helcim', billing: { first_name: 'Hélène', last_name: 'Côté' } });
  let r: Response = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  const txt = await r.text();
  const b = sent[0] ?? {};
  check('200 + checkoutToken', r.status === 200 && JSON.parse(txt).checkoutToken === 'chk_1' && JSON.parse(txt).amountCents === 10000, txt);
  check('le secret ne part pas au navigateur', !txt.includes('SECRET-XYZ'));
  check('corps : 100 $ CAD fr, sans écran de confirmation', b.amount === 100 && b.currency === 'CAD' && b.language === 'fr' && b.confirmationScreen === false && b.paymentType === 'purchase' && b.paymentMethod === 'cc', b);
  check('corps : facture NEO-9', b.invoiceRequest?.invoiceNumber === 'NEO-9' && b.invoiceRequest?.lineItems?.[0]?.total === 100, b.invoiceRequest);
  check('corps : couleur NEO', b.customStyling?.brandColor === '00BBB1');
  check('métas enregistrées', meta('_neo_helcim_secret') === 'SECRET-XYZ' && meta('_neo_helcim_checkout') === 'chk_1' && String(meta('_neo_helcim_cents')) === '10000', order.meta_data);

  check('sans adresse complète : aucun customerRequest', b.customerRequest === undefined && b.customerCode === undefined, b);

  const fullBilling = { first_name: 'Hélène', last_name: 'Côté', address_1: '7005 boul Taschereau', address_2: 'App. 350', city: 'Brossard', state: 'QC', country: 'CA', postcode: 'J4Z 1A7', phone: '+1 (514) 555-1234', email: 'helene@exemple.com' };
  resetOrder({ payment_method: 'helcim', billing: fullBilling }); sent.length = 0;
  r = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  const c = sent[0]?.customerRequest ?? {};
  check('adresse complète → customerRequest NEO-C9, sans customerCode au premier niveau', r.status === 200 && c.customerCode === 'NEO-C9' && c.contactName === 'Hélène Côté' && sent[0].customerCode === undefined, sent[0]);
  check('billingAddress remplie (pays CAN, téléphone 10 chiffres)',
    c.billingAddress?.name === 'Hélène Côté' && c.billingAddress?.street1 === '7005 boul Taschereau' && c.billingAddress?.street2 === 'App. 350'
    && c.billingAddress?.city === 'Brossard' && c.billingAddress?.province === 'QC' && c.billingAddress?.country === 'CAN'
    && c.billingAddress?.postalCode === 'J4Z 1A7' && c.billingAddress?.phone === '5145551234' && c.cellPhone === '5145551234'
    && c.billingAddress?.email === 'helene@exemple.com', c);

  resetOrder({ payment_method: 'helcim', billing: { ...fullBilling, postcode: '' } }); sent.length = 0;
  r = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  check('code postal manquant → pas de customerRequest', r.status === 200 && sent[0]?.customerRequest === undefined, sent[0]);

  resetOrder({ payment_method: 'helcim', billing: { ...fullBilling, phone: '555-12' } }); sent.length = 0;
  r = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  check('téléphone invalide → omis, adresse quand même envoyée', r.status === 200 && sent[0]?.customerRequest?.billingAddress?.street1 && sent[0].customerRequest.cellPhone === undefined && sent[0].customerRequest.billingAddress.phone === undefined, sent[0]?.customerRequest);

  resetOrder({ payment_method: 'helcim', billing: fullBilling }); sent.length = 0;
  initErrors = [new h.HelcimError(400, 'Helcim 400 customer exists')];
  r = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  check('Helcim refuse le client → relance sans adresse, paiement ouvert', r.status === 200 && sent.length === 2 && sent[0].customerRequest && sent[1].customerRequest === undefined && sent[1].customerCode === undefined && meta('_neo_helcim_checkout') === 'chk_1', { status: r.status, n: sent.length });

  resetOrder({ payment_method: 'helcim', billing: fullBilling }); sent.length = 0;
  initErrors = [new h.HelcimError(500, 'Helcim 500')];
  r = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  check('panne Helcim (500) → 502, pas de relance', r.status === 502 && sent.length === 1);
  initErrors = [];

  resetOrder({ payment_method: 'helcim', total: '40.30', meta_data: [
    { key: '_neo_gift_card_number', value: 'A-B' }, { key: '_neo_gift_card_id', value: '1' }, { key: '_neo_gift_card_amount', value: '40.00' },
    { key: '_neo_gift_card_debited', value: 'yes' }] });
  sent.length = 0;
  r = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  check('reste de 30 ¢ → 400 sous_minimum, aucun appel Helcim', r.status === 400 && (await r.json()).code === 'sous_minimum' && sent.length === 0);

  resetOrder({ payment_method: 'stripe' }); sent.length = 0;
  r = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  check('commande non Helcim → 400, aucun appel', r.status === 400 && sent.length === 0);
  withSecret(); sent.length = 0;
  r = await init.POST(req('http://x/api/hcm/initialize', { orderId: 9 }));
  check('session déjà ouverte → 409, secret intact', r.status === 409 && sent.length === 0 && meta('_neo_helcim_secret') === 'SECRET-XYZ');

  console.log('confirm');
  withSecret(); tx = data();
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data()) }));
  check('approuvé → payée une fois + note', r.status === 200 && log.paidPuts === 1 && log.notes.some((n) => n.includes('Paiement Helcim approuvé')), log);
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data()) }));
  check('rejoué → 200, toujours une seule écriture', r.status === 200 && (await r.json()).approved === true && log.paidPuts === 1);

  withSecret(); tx = data({ invoiceNumber: undefined });
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data(), 'faux') }));
  check('hash invalide sans facture NEO → 400, rien de payé', r.status === 400 && log.paidPuts === 0);
  withSecret(); tx = data();
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data(), 'faux') }));
  check('hash invalide mais Helcim confirme NEO-9 → payée', r.status === 200 && log.paidPuts === 1);
  withSecret(); txError = new h.HelcimError(401, 'No access permission');
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data(), 'faux') }));
  check('hash invalide et lecture refusée → 400, rien de payé', r.status === 400 && log.paidPuts === 0);
  txError = null;

  withSecret(); txError = new h.HelcimError(401, 'No access permission');
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data()) }));
  check('hash valide, lecture Helcim refusée (401) → payée quand même', r.status === 200 && log.paidPuts === 1, log);
  txError = null;

  withSecret(); tx = data({ amount: '90.00' });
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data({ amount: '90.00' })) }));
  check('montant différent → 400 + note', r.status === 400 && log.paidPuts === 0 && log.notes.length === 1);

  withSecret(); tx = data({ currency: 'USD' });
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data({ currency: 'USD' })) }));
  check('devise USD → 400', r.status === 400 && log.paidPuts === 0);

  withSecret(); tx = data({ status: 'DECLINED' });
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data({ status: 'DECLINED' })) }));
  check('refusée → 400', r.status === 400 && log.paidPuts === 0);

  withSecret(); tx = data({ invoiceNumber: 'NEO-10' });
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data({ invoiceNumber: 'NEO-10' })) }));
  check('transaction d’une autre commande → 400', r.status === 400 && log.paidPuts === 0);

  resetOrder(); tx = data({ invoiceNumber: undefined });
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data()) }));
  check('sans secret ni facture NEO → 400', r.status === 400 && log.paidPuts === 0);

  console.log('abandon');
  withSecret();
  r = await abandon.POST(req('http://x/api/hcm/abandon', { orderId: 9, checkoutToken: 'chk_1' }));
  check('en attente + bon jeton → annulée', r.status === 200 && (await r.json()).cancelled === true && order.status === 'cancelled');
  withSecret();
  r = await abandon.POST(req('http://x/api/hcm/abandon', { orderId: 9 }));
  check('sans jeton → intacte', (await r.json()).cancelled === false && order.status === 'pending');
  withSecret();
  r = await abandon.POST(req('http://x/api/hcm/abandon', { orderId: 9, checkoutToken: 'chk_autre' }));
  check('mauvais jeton → intacte', (await r.json()).cancelled === false && order.status === 'pending');
  withSecret({ payment_method: 'stripe' });
  r = await abandon.POST(req('http://x/api/hcm/abandon', { orderId: 9, checkoutToken: 'chk_1' }));
  check('commande non Helcim → intacte', (await r.json()).cancelled === false && order.status === 'pending');
  withSecret({ status: 'processing', date_paid: 'x' });
  r = await abandon.POST(req('http://x/api/hcm/abandon', { orderId: 9, checkoutToken: 'chk_1' }));
  const ja = await r.json();
  check('payée (webhook passé) → intacte + paid:true', ja.cancelled === false && ja.paid === true && order.status === 'processing', ja);

  console.log('webhook');
  const { createHmac } = await import('node:crypto');
  const hook = await import('../app/api/hcm/webhook/route');
  const token = process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN as string;
  const send = (payload: unknown, bad = false) => {
    const body = JSON.stringify(payload);
    const sig = createHmac('sha256', Buffer.from(token, 'base64')).update(`msg_1.1716412291.${body}`).digest('base64');
    return hook.POST(req('http://x/api/hcm/webhook', body, {
      'webhook-id': 'msg_1', 'webhook-timestamp': '1716412291', 'webhook-signature': `v1,${bad ? 'AAAA' + sig.slice(4) : sig}`,
    }));
  };
  const ev = { id: '777', type: 'cardTransaction' };

  resetOrder(); tx = data();
  r = await send(ev, true);
  check('signature invalide → 401', r.status === 401 && log.paidPuts === 0);

  resetOrder(); tx = data();
  r = await send({ data: {}, type: 'terminalCancel' });
  check('terminalCancel → 200, rien', r.status === 200 && log.paidPuts === 0 && log.notes.length === 0);

  resetOrder(); tx = data();
  r = await send(ev);
  check('approuvée NEO-9 → payée', r.status === 200 && log.paidPuts === 1 && order.status === 'processing');
  r = await confirm.POST(req('http://x/api/hcm/confirm', { orderId: 9, rawDataResponse: raw(data()) }));
  check('webhook puis confirm → une seule écriture, une note', r.status === 200 && log.paidPuts === 1 && log.notes.filter((n) => n.includes('approuvé')).length === 1 && log.giftDebits <= 1);

  resetOrder({ status: 'cancelled' }); tx = data();
  r = await send(ev);
  check('commande annulée → remise payée + ALERTE', r.status === 200 && log.paidPuts === 1 && log.notes.some((n) => n.includes('ALERTE')), log.notes);

  resetOrder(); tx = data({ invoiceNumber: 'INV0001' });
  r = await send(ev);
  check('facture sans NEO- → 200, rien', r.status === 200 && log.paidPuts === 0 && log.notes.length === 0);

  resetOrder(); tx = data({ type: 'refund' });
  r = await send(ev);
  check('remboursement → 200, rien', r.status === 200 && log.paidPuts === 0 && log.notes.length === 0);

  resetOrder(); tx = data({ amount: '90.00' });
  r = await send(ev);
  check('montant différent → 200, pas payée, note ALERTE', r.status === 200 && log.paidPuts === 0 && log.notes.some((n) => n.includes('ALERTE')));

  resetOrder(); txError = new h.HelcimError(403, 'Forbidden');
  r = await send(ev);
  check('Helcim 403 (transaction de la clinique) → 200 ignoré', r.status === 200 && log.paidPuts === 0);
  txError = new Error('réseau');
  r = await send(ev);
  check('erreur réseau → 500 (Helcim réessaiera)', r.status === 500);
  txError = null;

  const saved = process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN; delete process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN;
  r = await send(ev);
  check('jeton vérificateur absent → 500', r.status === 500);
  process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN = saved;

  if (failures) { console.error(`\n${failures} échec(s)`); process.exit(1); }
  console.log('\nTout est vert.');
})();
