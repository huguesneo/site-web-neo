import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import Carrieres from '@/views/Carrieres';
import { postesOuverts } from '@/lib/carrieres';

// Régénérée toutes les heures : un poste dont la date limite est passée
// disparaît de lui-même, sans redéploiement.
export const revalidate = 3600;

const DESCRIPTION =
  'Depuis 2015, NEO Performance accompagne plus de 15 000 personnes dans l\'optimisation de leur santé et de leur composition corporelle. Nous recherchons des personnes fiables et autonomes qui souhaitent évoluer avec nous.';

export const metadata: Metadata = {
  title: 'Carrières',
  description: DESCRIPTION,
  alternates: {
    canonical: 'https://www.neoperformance.ca/carrieres',
  },
  openGraph: {
    title: 'Carrières | NEO Performance',
    description: DESCRIPTION,
    url: 'https://www.neoperformance.ca/carrieres',
    siteName: 'NEO Performance',
    locale: 'fr_CA',
    type: 'website',
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function Page() {
  return <Carrieres postes={postesOuverts()} />;
}
