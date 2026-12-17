import Stripe from 'stripe';

/** Identifie les paiements de la boutique (les intentions d'autres produits sont ignorées). */
export const STRIPE_SITE_TAG = 'neoperformance.ca-boutique';

let override: Stripe | null = null;
/** Réservé aux tests : remplace le client Stripe. */
export function setStripeForTests(client: Stripe | null) { override = client; }

export function getStripe(): Stripe {
  if (override) return override;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Configuration Stripe manquante côté serveur (STRIPE_SECRET_KEY).');
  return new Stripe(key);
}
