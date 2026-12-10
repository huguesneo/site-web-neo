import type { MetadataRoute } from 'next';
import { client } from '@/sanity/lib/client';
import { postSlugsQuery } from '@/sanity/lib/queries';
import { getShopProducts } from '@/services/products';
import { NEO_ACCOMPANIMENT_CATEGORY } from '@/constants';
import { postesOuverts } from '@/lib/carrieres';
import { PAGES_SEO } from '@/data/pagesSeo';
import { CATEGORIES_BOUTIQUE } from '@/data/categoriesBoutique';
import { INFOS_NATUROPATHES } from '@/data/naturopathes';
import { PAGES_PILIERS } from '@/data/pagesPiliers';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://www.neoperformance.ca';

  let blogPosts: MetadataRoute.Sitemap = [];
  try {
    const slugs = await client.fetch<{ slug: string }[]>(postSlugsQuery);
    blogPosts = slugs.map((s) => ({
      url: `${baseUrl}/blog/${s.slug}`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  } catch {
    // Sanity non configuré ou indisponible : on sert quand même le reste du sitemap
  }

  let productPages: MetadataRoute.Sitemap = [];
  try {
    const products = await getShopProducts();
    productPages = products
      // « Accompagnement NEO » réservé aux clients → hors sitemap.
      .filter((p) => p.category !== NEO_ACCOMPANIMENT_CATEGORY)
      .map((p) => ({
      url: `${baseUrl}/boutique/${p.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));
  } catch {
    // WooCommerce indisponible : on sert quand même le reste du sitemap
  }

  return [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/approche`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/consultation`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    ...PAGES_SEO.map((p) => ({
      url: `${baseUrl}${p.path}`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: p.path === '/programme' ? 0.9 : 0.8,
    })),
    ...PAGES_PILIERS.map((p) => ({
      url: `${baseUrl}${p.path}`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    {
      url: `${baseUrl}/equipe`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    ...INFOS_NATUROPATHES.map((n) => ({
      url: `${baseUrl}/equipe/${n.slug}`,
      lastModified: new Date(),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
    {
      url: `${baseUrl}/temoignages`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/boutique`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    ...CATEGORIES_BOUTIQUE.map((c) => ({
      url: `${baseUrl}/boutique/categorie/${c.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
    {
      url: `${baseUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/quiz`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/carrieres`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.5,
    },
    ...postesOuverts().map((p) => ({
      url: `${baseUrl}/carrieres/${p.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.5,
    })),
    {
      url: `${baseUrl}/politique-de-confidentialite`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/conditions-dutilisation`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    ...productPages,
    ...blogPosts,
  ];
}
