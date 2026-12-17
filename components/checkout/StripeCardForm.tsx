'use client';
import { forwardRef, useImperativeHandle } from 'react';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';

const CLE_PUBLIABLE = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';

// Une seule instance Stripe.js pour toute la session de navigation.
let stripePromise: Promise<Stripe | null> | null = null;
const obtenirStripe = () => (stripePromise ??= loadStripe(CLE_PUBLIABLE, { locale: 'fr-CA' }));

export interface StripeCardFormHandle {
  /** Valide la carte saisie, SANS créer de commande. Retourne un message d'erreur ou null. */
  validate(): Promise<string | null>;
  /** Crée le paiement côté serveur, confirme la carte sur place, puis fait finaliser la commande. */
  pay(args: {
    orderId: number;
    customer: { firstName: string; lastName: string; email: string; phone: string };
    amountCents: number;
  }): Promise<{ approved: true } | { approved: false; error: string }>;
}

const ERR_PAS_PRET = 'Le formulaire de carte n’est pas encore chargé. Patiente un instant et réessaie.';

const Inner = forwardRef<StripeCardFormHandle>(function Inner(_props, ref) {
  const stripe = useStripe();
  const elements = useElements();

  useImperativeHandle(ref, () => ({
    async validate() {
      if (!stripe || !elements) return ERR_PAS_PRET;
      const { error } = await elements.submit();
      return error ? (error.message ?? 'Vérifie les informations de ta carte.') : null;
    },

    async pay({ orderId, customer, amountCents }) {
      if (!stripe || !elements) return { approved: false, error: ERR_PAS_PRET };

      const { error: submitError } = await elements.submit();
      if (submitError) return { approved: false, error: submitError.message ?? 'Vérifie les informations de ta carte.' };
      elements.update({ amount: amountCents });

      // 1) Le serveur crée le paiement avec le montant de WooCommerce.
      const res = await fetch('/api/stripe/payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, customer: { email: customer.email } }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.clientSecret) {
        return { approved: false, error: data.error || 'Le paiement n’a pas pu être lancé. Réessaie dans un instant.' };
      }

      // 2) Confirmation de la carte, sans quitter la page.
      const fullName = `${customer.firstName} ${customer.lastName}`.trim();
      const { error } = await stripe.confirmPayment({
        elements,
        clientSecret: data.clientSecret,
        redirect: 'if_required',
        confirmParams: {
          // Exigée par Stripe avec le paiement automatique, même avec redirect: 'if_required'.
          // Jamais utilisée en pratique : le serveur interdit les moyens qui redirigent
          // (allow_redirects: 'never'), la carte et la 3-D Secure restent sur la page.
          return_url: `${window.location.origin}/checkout`,
          payment_method_data: {
            billing_details: { name: fullName, email: customer.email, phone: customer.phone },
          },
        },
      });
      // Erreur autre qu'un refus de carte (ex. validation) : on ne touche pas à la commande.
      if (error && error.type !== 'card_error') {
        return { approved: false, error: error.message ?? 'Le paiement a échoué.' };
      }

      // 3) Le serveur relit le paiement chez Stripe : finalise la commande (payé) ou l'annule (refus).
      const conf = await fetch('/api/stripe/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, paymentIntentId: data.paymentIntentId }),
      });
      const confData = await conf.json().catch(() => ({}));
      if (error) return { approved: false, error: error.message ?? confData.error ?? 'Ta carte a été refusée.' };
      if (!conf.ok || !confData.approved) {
        return { approved: false, error: confData.error || 'Le paiement n’a pas pu être confirmé.' };
      }
      return { approved: true };
    },
  }));

  // Sans la section facultative « Enregistrer mes informations » (Stripe Link).
  return <PaymentElement options={{ layout: 'tabs', wallets: { link: 'never' } }} />;
});

/*
  Formulaire de carte Stripe affiché dans la page (intention différée : le
  formulaire apparaît avant que la commande existe). La carte est saisie dans
  le cadre sécurisé de Stripe et ne transite jamais par nos serveurs.
*/
const StripeCardForm = forwardRef<StripeCardFormHandle, { estimatedCents: number }>(function StripeCardForm(
  { estimatedCents },
  ref,
) {
  if (!CLE_PUBLIABLE) {
    return (
      <p role="alert" className="text-sm text-red-600">
        Le paiement n&apos;est pas configuré (clé Stripe manquante).
      </p>
    );
  }
  return (
    <Elements
      stripe={obtenirStripe()}
      options={{
        mode: 'payment',
        currency: 'cad',
        amount: Math.max(50, estimatedCents), // minimum Stripe : 0,50 $
        // Pas de paymentMethodTypes : Stripe refuse un formulaire à liste fixe avec un
        // paiement créé en mode « automatique » (voir app/api/stripe/payment-intent).
        locale: 'fr-CA',
        appearance: { theme: 'stripe', variables: { borderRadius: '12px' } },
      }}
    >
      <Inner ref={ref} />
    </Elements>
  );
});

export default StripeCardForm;
