export {};
/*
 * Tests de la finalisation partagée Moneris/Stripe (lib/payments/finalize.ts),
 * avec un faux serveur WooCommerce en mémoire (fetch remplacé).
 * Lancer : npx tsx scripts/test-payment-finalize.ts
 */
process.env.WC_URL = 'https://wc.test';
process.env.WC_KEY = 'k';
process.env.WC_SECRET = 's';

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
  order = { id: 1, status: 'pending', total: '100.00', line_items: [{ product_id: 1 }], meta_data: [], ...extra };
}

globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input);
  const method = init?.method ?? 'GET';
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.includes('pimwick')) { log.giftDebits++; return json({}); }
  if (url.includes('/notes')) { log.notes.push(JSON.parse(init.body).note); return json({}); }
  if (method === 'PUT') {
    const body = JSON.parse(init.body);
    if (body.set_paid) { log.paidPuts++; order.status = body.status; order.date_paid = '2026-12-17'; }
    if (body.status === 'cancelled') order.status = 'cancelled';
    if (body.meta_data) for (const m of body.meta_data) order.meta_data = [...order.meta_data.filter((x: any) => x.key !== m.key), m];
    return json(order);
  }
  return json(order);
}) as typeof fetch;

(async () => {
  const { getAuthoritativeOrder, finalizePaidOrder } = await import('../lib/payments/finalize');

  console.log('getAuthoritativeOrder');
  resetOrder({ status: 'processing', date_paid: 'x' });
  let rejected = false;
  try { await getAuthoritativeOrder(1); } catch { rejected = true; }
  check('refuse une commande déjà payée', rejected);
  resetOrder();
  check('lit le total en cents', (await getAuthoritativeOrder(1)).amountCents === 10000);

  console.log('finalizePaidOrder');
  resetOrder();
  const a = await finalizePaidOrder({ orderId: 1, order, transactionId: 'pi_1', providerLabel: 'Stripe', amountCents: 10000 });
  check('premier appel : payée', a.alreadyPaid === false && log.paidPuts === 1 && order.status === 'processing');
  check('une note « Stripe approuvé »', log.notes.length === 1 && log.notes[0].includes('Paiement Stripe approuvé : 100.00 $'), log.notes);
  const b = await finalizePaidOrder({ orderId: 1, order, transactionId: 'pi_1', providerLabel: 'Stripe', amountCents: 10000 });
  check('second appel : déjà payée, rien écrit', b.alreadyPaid === true && log.paidPuts === 1 && log.notes.length === 1);

  resetOrder({
    meta_data: [
      { key: '_neo_gift_card_number', value: 'AAAA-BBBB' },
      { key: '_neo_gift_card_id', value: '7' },
      { key: '_neo_gift_card_amount', value: '40.00' },
    ],
  });
  await finalizePaidOrder({ orderId: 1, order, transactionId: 'pi_2', providerLabel: 'Stripe', amountCents: 6000 });
  await finalizePaidOrder({ orderId: 1, order, transactionId: 'pi_2', providerLabel: 'Stripe', amountCents: 6000 });
  check('carte-cadeau débitée une seule fois', log.giftDebits === 1, log.giftDebits);

  resetOrder({ line_items: [{ product_id: 5531 }] });
  await finalizePaidOrder({ orderId: 1, order, transactionId: 'pi_3', providerLabel: 'Moneris', amountCents: 10000 });
  check('cartes-cadeaux seulement → completed', order.status === 'completed', order.status);

  if (failures) { console.error(`\n${failures} échec(s)`); process.exit(1); }
  console.log('\nTout est bon.');
})();
