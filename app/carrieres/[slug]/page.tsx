import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import { redirect } from 'next/navigation';
import CarrierePoste from '@/views/CarrierePoste';
import { postesOuverts, trouverPosteOuvert } from '@/lib/carrieres';

// Régénérée toutes les heures : un poste expiré renvoie vers /carrieres sans redéploiement.
export const revalidate = 3600;

type Params = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return postesOuverts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const poste = trouverPosteOuvert(slug);
  if (!poste) return { title: 'Carrières', robots: { index: false } };

  const url = `https://www.neoperformance.ca/carrieres/${poste.slug}`;
  return {
    title: `${poste.titre} | Carrières`,
    description: poste.resume,
    alternates: { canonical: url },
    openGraph: {
      title: `${poste.titre} | Carrières | NEO Performance`,
      description: poste.resume,
      url,
      siteName: 'NEO Performance',
      locale: 'fr_CA',
      type: 'website',
      images: [DEFAULT_OG_IMAGE],
    },
  };
}

export default async function Page({ params }: Params) {
  const { slug } = await params;
  const poste = trouverPosteOuvert(slug);
  // Poste inactif, inexistant ou dont la date limite est passée.
  if (!poste) redirect('/carrieres');

  return (
    <CarrierePoste
      poste={poste}
      postesOuverts={postesOuverts().map((p) => ({ slug: p.slug, titre: p.titre }))}
    />
  );
}
