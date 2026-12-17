/** Minimum encaissable par Stripe en CAD (0,50 $). */
export const STRIPE_MIN_CENTS = 50;

/** Montant à encaisser par carte = total de la commande − carte-cadeau. */
export function cardAmountCents(
  totalCents: number,
  giftCardCents: number,
): { cents: number } | { error: 'couvert_par_carte_cadeau' | 'sous_minimum' } {
  const cents = totalCents - giftCardCents;
  if (cents <= 0) return { error: 'couvert_par_carte_cadeau' };
  if (cents < STRIPE_MIN_CENTS) return { error: 'sous_minimum' };
  return { cents };
}
