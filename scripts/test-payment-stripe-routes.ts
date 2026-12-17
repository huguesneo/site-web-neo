export {};
/*
 * Tests des routes Stripe (payment-intent, confirm, webhook) avec un faux
 * WooCommerce en mémoire et de fausses intentions Stripe.
 * Lancer : npx tsx scripts/test-payment-stripe-routes.ts
 */
process.env.WC_URL = 'https://wc.test';
process.env.WC_KEY = 'k';
process.env.WC_SECRET = 's';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
process.env.STRIPE_WEBHOOK_GRACE_MS = '0';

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

(async () => {
  const Stripe = (await import('stripe')).default;
  const { setStripeForTests, STRIPE_SITE_TAG } = await import('../lib/stripe/server');
  const real = new Stripe('sk_test_123');

  let intent: any = {};
  const calls = { create: 0, cancel: 0 };
  (real as any).paymentIntents = {
    create: async (p: any) => { calls.create++; return { id: 'pi_new', client_secret: 'secret', ...p }; },
    retrieve: async () => intent,
    cancel: async () => { calls.cancel++; return {}; },
  };
  setStripeForTests(real);

  const pay = await import('../app/api/stripe/payment-intent/route');
  const confirm = await import('../app/api/stripe/confirm/route');
  const hook = await import('../app/api/stripe/webhook/route');
  const mk = (over: any = {}) => ({ id: 'pi_1', amount: 10000, currency: 'cad', status: 'succeeded', metadata: { orderId: '9', site: STRIPE_SITE_TAG }, ...over });

  console.log('payment-intent');
  resetOrder();
  let r: Response = await pay.POST(req('http://x/api/stripe/payment-intent', { orderId: 9 }));
  const j = await r.json();
  check('crée une intention de 100 $ CAD', r.status === 200 && j.amountCents === 10000 && j.clientSecret === 'secret', j);
  resetOrder({ total: '40.30', meta_data: [
    { key: '_neo_gift_card_number', value: 'A-B' }, { key: '_neo_gift_card_id', value: '1' }, { key: '_neo_gift_card_amount', value: '40.00' },
    { key: '_neo_gift_card_debited', value: 'yes' }] });
  calls.create = 0;
  r = await pay.POST(req('http://x/api/stripe/payment-intent', { orderId: 9 }));
  check('reste de 30 ¢ → 400 sous_minimum, aucun appel Stripe', r.status === 400 && (await r.json()).code === 'sous_minimum' && calls.create === 0);

  console.log('confirm');
  resetOrder(); intent = mk();
  r = await confirm.POST(req('http://x/api/stripe/confirm', { orderId: 9, paymentIntentId: 'pi_1' }));
  check('intention payée → commande payée une fois', r.status === 200 && log.paidPuts === 1 && order.status === 'processing');
  resetOrder(); intent = mk({ metadata: { orderId: '10', site: STRIPE_SITE_TAG } });
  r = await confirm.POST(req('http://x/api/stripe/confirm', { orderId: 9, paymentIntentId: 'pi_1' }));
  check('intention d’une autre commande → 400, rien écrit', r.status === 400 && log.paidPuts === 0 && log.notes.length === 0);
  resetOrder(); intent = mk({ amount: 500 });
  r = await confirm.POST(req('http://x/api/stripe/confirm', { orderId: 9, paymentIntentId: 'pi_1' }));
  check('montant différent → 400, rien écrit', r.status === 400 && log.paidPuts === 0);
  resetOrder(); intent = mk({ status: 'requires_payment_method', last_payment_error: { message: 'declined' } }); calls.cancel = 0;
  r = await confirm.POST(req('http://x/api/stripe/confirm', { orderId: 9, paymentIntentId: 'pi_1' }));
  check('refus → 402, intention et commande annulées, note ajoutée', r.status === 402 && calls.cancel === 1 && order.status === 'cancelled' && log.notes.length === 1, { s: r.status, o: order.status });

  console.log('webhook');
  const evt = (over: any) => JSON.stringify({ id: 'evt_1', object: 'event', type: 'payment_intent.succeeded', data: { object: mk(over) } });
  const signed = (payload: string) => ({ 'stripe-signature': real.webhooks.generateTestHeaderString({ payload, secret: 'whsec_test' }) });
  resetOrder();
  let p = evt({});
  r = await hook.POST(req('http://x/api/stripe/webhook', p, { 'stripe-signature': 't=1,v1=bad' }));
  check('signature invalide → 400', r.status === 400 && log.paidPuts === 0);
  p = evt({ metadata: {} });
  r = await hook.POST(req('http://x/api/stripe/webhook', p, signed(p)));
  check('intention sans orderId → 200, rien écrit', r.status === 200 && log.paidPuts === 0 && log.notes.length === 0);
  p = evt({});
  r = await hook.POST(req('http://x/api/stripe/webhook', p, signed(p)));
  check('onglet fermé : le webhook marque la commande payée', r.status === 200 && log.paidPuts === 1 && order.status === 'processing');
  intent = mk();
  r = await confirm.POST(req('http://x/api/stripe/confirm', { orderId: 9, paymentIntentId: 'pi_1' }));
  check('confirm après webhook : une seule écriture payée et une seule note', r.status === 200 && log.paidPuts === 1 && log.notes.length === 1, log);

  if (failures) { console.error(`\n${failures} échec(s)`); process.exit(1); }
  console.log('\nTout est bon.');
})();
