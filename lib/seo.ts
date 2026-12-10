import type { Metadata } from 'next';

export const SITE_URL = 'https://www.neoperformance.ca';
export const SITE_NAME = 'NEO Performance';

// Image de partage par défaut (1200 × 630) : photo d'une rencontre en clinique.
// Utilisée par toute page qui n'a pas sa propre image.
export const DEFAULT_OG_IMAGE = {
  url: `${SITE_URL}/og-default.jpg`,
  width: 1200,
  height: 630,
  alt: 'Rencontre avec une naturopathe à la clinique NEO Performance de Brossard',
};

interface PageSeo {
  /** Titre complet de l'onglet, 60 caractères max (aucun suffixe ajouté). */
  title: string;
  /** Meta description, 155 caractères max. */
  description: string;
  /** Chemin canonique, ex. « /approche ». */
  path: string;
  /** Image de partage propre à la page ; sinon l'image par défaut. */
  image?: { url: string; width?: number; height?: number; alt?: string };
}

/**
 * Métadonnées standard d'une page publique : titre absolu (pas de gabarit
 * « | NEO Performance » ajouté derrière, pour tenir sous 60 caractères),
 * canonique, Open Graph et Twitter avec une image toujours présente.
 */
export function pageMetadata({ title, description, path, image }: PageSeo): Metadata {
  const url = `${SITE_URL}${path === '/' ? '/' : path}`;
  const og = image ?? DEFAULT_OG_IMAGE;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: 'fr_CA',
      type: 'website',
      images: [og],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [og.url],
    },
  };
}
