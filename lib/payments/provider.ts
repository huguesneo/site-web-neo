/**
 * Interrupteur du fournisseur de paiement de la boutique.
 * Variable serveur PAYMENT_PROVIDER : « stripe » ou « moneris » (défaut).
 */
export type PaymentProvider = 'moneris' | 'stripe';

export function resolveProvider(raw: string | undefined): PaymentProvider {
  return (raw ?? '').trim().toLowerCase() === 'stripe' ? 'stripe' : 'moneris';
}

export function paymentMethodFor(provider: PaymentProvider): { payment_method: string; payment_method_title: string } {
  return provider === 'stripe'
    ? { payment_method: 'stripe', payment_method_title: 'Stripe' }
    : { payment_method: 'moneris', payment_method_title: 'Moneris' };
}
