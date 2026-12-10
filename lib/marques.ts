/**
 * Marque d'un produit de la boutique, déduite de son nom WooCommerce
 * (WooCommerce n'a pas de taxonomie de marque). Sert aux données structurées
 * Product et aux textes alternatifs des images. Utilisable côté client.
 */

const MARQUES: Array<{ nom: string; prefixe: RegExp }> = [
  { nom: 'Designs for Health', prefixe: /^designs?\s+for\s+health\b/i },
  { nom: 'Evo Lab', prefixe: /^evo\s*lab\b/i },
  { nom: 'Metagenics', prefixe: /^metagenics\b/i },
  { nom: 'ATP Lab', prefixe: /^atp(\s+lab)?\b/i },
  { nom: 'SIIP', prefixe: /^siip\b/i },
];

// Produits vendus par la clinique elle-même (carte-cadeau, suivis).
const PRODUITS_NEO = /^(carte-cadeau|bloc de suivis neo)/i;

export interface MarqueProduit {
  /** Marque reconnue, ou undefined si le nom ne permet pas de la connaître. */
  marque?: string;
  /** Nom du produit sans le préfixe de marque. */
  nomCourt: string;
}

export function marqueProduit(nom: string): MarqueProduit {
  const propre = nom.replace(/\s+/g, ' ').trim();
  for (const m of MARQUES) {
    if (m.prefixe.test(propre)) {
      const nomCourt = propre.replace(m.prefixe, '').replace(/^[\s\-–:]+/, '').trim();
      return { marque: m.nom, nomCourt: nomCourt || propre };
    }
  }
  if (PRODUITS_NEO.test(propre)) return { marque: 'NEO Performance', nomCourt: propre };
  return { nomCourt: propre };
}

/** Texte alternatif d'une image de produit : marque et nom du produit. */
export function altProduit(nom: string): string {
  const { marque, nomCourt } = marqueProduit(nom);
  if (!marque || marque === 'NEO Performance') return nomCourt;
  return `${marque} ${nomCourt}`;
}
