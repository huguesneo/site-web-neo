/** Adresse d'un appel à l'API WooCommerce, clés comprises (serveur seulement). */
// Lues à chaque appel (et non au chargement du module) pour rester testables.
export function wc(path: string): string {
  const u = new URL(`${process.env.WC_URL}/wp-json/wc/v3${path}`);
  u.searchParams.set('consumer_key', process.env.WC_KEY as string);
  u.searchParams.set('consumer_secret', process.env.WC_SECRET as string);
  return u.toString();
}
