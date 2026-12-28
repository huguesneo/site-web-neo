import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Shop from '@/views/Shop';
import { getShopProducts } from '@/services/products';
import { ldJson } from '@/lib/boutique/donneesStructurees';
import { CATEGORIES_BOUTIQUE } from '@/data/categoriesBoutique';
import { NEO_ACCOMPANIMENT_CATEGORY } from '@/constants';
import { pageMetadata, SITE_URL } from '@/lib/seo';

// Même cache que la boutique (10 min).
export const revalidate = 600;
// Seules les catégories définies dans data/categoriesBoutique.ts existent : les autres font
// notFound() plus bas. Pas de `dynamicParams = false` : après un rafraîchissement demandé par
// NEO Hub, Next répondrait 404 aux vraies catégories au lieu de les reconstruire.

export function generateStaticParams() {
  return CATEGORIES_BOUTIQUE.map((c) => ({ slug: c.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = CATEGORIES_BOUTIQUE.find((x) => x.slug === slug);
  if (!c) return {};
  return pageMetadata({ title: c.title, description: c.description, path: `/boutique/categorie/${c.slug}` });
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const c = CATEGORIES_BOUTIQUE.find((x) => x.slug === slug);
  if (!c) notFound();

  const produits = (await getShopProducts()).filter(
    (p) => p.wcCategories?.includes(c.wcSlug) && p.category !== NEO_ACCOMPANIMENT_CATEGORY
  );
  const url = `${SITE_URL}/boutique/categorie/${c.slug}`;

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Boutique', item: `${SITE_URL}/boutique` },
      { '@type': 'ListItem', position: 3, name: c.label, item: url },
    ],
  };

  const collectionLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: c.h1,
    description: c.description,
    url,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: produits.length,
      itemListElement: produits.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${SITE_URL}/boutique/${p.slug}`,
        name: p.name,
      })),
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(collectionLd) }} />
      <Shop initialProducts={produits} categorie={c} />
    </>
  );
}
