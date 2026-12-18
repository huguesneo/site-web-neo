/**
 * Interrupteur du fournisseur de paiement de la boutique.
 * Variable serveur PAYMENT_PROVIDER : « stripe », « helcim » ou « moneris » (défaut).
 */
export type PaymentProvider = 'moneris' | 'stripe' | 'helcim';

export function resolveProvider(raw: string | undefined): PaymentProvider {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === 'stripe') return 'stripe';
  if (v === 'helcim') return 'helcim';
  return 'moneris';
}

export function paymentMethodFor(provider: PaymentProvider): { payment_method: string; payment_method_title: string } {
  if (provider === 'stripe') return { payment_method: 'stripe', payment_method_title: 'Stripe' };
  if (provider === 'helcim') return { payment_method: 'helcim', payment_method_title: 'Helcim' };
  return { payment_method: 'moneris', payment_method_title: 'Moneris' };
}
