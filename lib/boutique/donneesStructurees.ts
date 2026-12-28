import type { GHLProduct } from '../../data/ghlProducts';

/** Offre d'un produit pour Google (données structurées) : prix et vraie disponibilité. */
export function offresLd(produit: GHLProduct, url: string) {
  const availability = `https://schema.org/${produit.inStock ? 'InStock' : 'OutOfStock'}`;
  const prix = (produit.variations ?? []).map((v) => parseFloat(v.price)).filter((n) => n > 0);
  if (!prix.length) {
    return { '@type': 'Offer', priceCurrency: 'CAD', price: parseFloat(produit.price).toFixed(2), availability, url };
  }
  return {
    '@type': 'AggregateOffer',
    priceCurrency: 'CAD',
    lowPrice: Math.min(...prix).toFixed(2),
    highPrice: Math.max(...prix).toFixed(2),
    offerCount: prix.length,
    availability,
    url,
  };
}

/** Texte d'une balise ld+json : un « < » dans un nom ou une description ne peut pas la fermer. */
export const ldJson = (donnees: unknown) => JSON.stringify(donnees).replace(/</g, '\\u003c');
