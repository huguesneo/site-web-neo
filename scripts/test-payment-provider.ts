/*
 * Tests de l'interrupteur de paiement et du calcul du montant (lib/payments).
 * Lancer : npx tsx scripts/test-payment-provider.ts
 */
import { resolveProvider, paymentMethodFor } from '../lib/payments/provider';
import { cardAmountCents } from '../lib/payments/amounts';

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.error(`  ✗ ${name}`, detail !== undefined ? JSON.stringify(detail) : ''); }
}

console.log('resolveProvider');
for (const v of ['stripe', ' Stripe ', 'STRIPE']) check(`"${v}" → stripe`, resolveProvider(v) === 'stripe');
for (const v of ['helcim', ' HELCIM ']) check(`"${v}" → helcim`, resolveProvider(v) === 'helcim');
for (const v of [undefined, '', 'moneris', 'paypal']) check(`${JSON.stringify(v)} → moneris`, resolveProvider(v) === 'moneris');

console.log('paymentMethodFor');
check('stripe', paymentMethodFor('stripe').payment_method === 'stripe' && paymentMethodFor('stripe').payment_method_title === 'Stripe');
check('moneris', paymentMethodFor('moneris').payment_method === 'moneris' && paymentMethodFor('moneris').payment_method_title === 'Moneris');

check('helcim', paymentMethodFor('helcim').payment_method === 'helcim' && paymentMethodFor('helcim').payment_method_title === 'Helcim');

console.log('cardAmountCents');
check('sans carte-cadeau', JSON.stringify(cardAmountCents(10000, 0)) === '{"cents":10000}');
check('carte-cadeau partielle', JSON.stringify(cardAmountCents(10000, 4000)) === '{"cents":6000}');
check('couvert exactement', JSON.stringify(cardAmountCents(10000, 10000)) === '{"error":"couvert_par_carte_cadeau"}');
check('couvert en trop', JSON.stringify(cardAmountCents(10000, 10100)) === '{"error":"couvert_par_carte_cadeau"}');
check('reste 30 ¢ → sous minimum', JSON.stringify(cardAmountCents(10000, 9970)) === '{"error":"sous_minimum"}');
check('reste 50 ¢ → accepté', JSON.stringify(cardAmountCents(10000, 9950)) === '{"cents":50}');

if (failures) { console.error(`\n${failures} échec(s)`); process.exit(1); }
console.log('\nTout est bon.');
