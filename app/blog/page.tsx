import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Blog, { DisplayPost } from '@/views/Blog';
import { client } from '@/sanity/lib/client';
import { postsQuery } from '@/sanity/lib/queries';
import { urlForImage } from '@/sanity/lib/image';
import { formatDateFR } from '@/sanity/lib/utils';

export const metadata: Metadata = pageMetadata({
  title: 'Perte de poids et hormones : le blogue NEO Performance',
  description: 'Perte de poids, cortisol, hormones et digestion : des articles appuyés par la science, écrits par nos naturopathes de Brossard.',
  path: '/blog',
});

const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?q=80&w=2670&auto=format&fit=crop';

// Revalide la liste toutes les 60 s (nouveaux articles visibles rapidement)
export const revalidate = 60;

interface RawPost {
  _id: string;
  title: string;
  slug: string;
  excerpt?: string;
  publishedAt?: string;
  mainImage?: Parameters<typeof urlForImage>[0];
  category?: string;
  author?: string;
}

export default async function Page() {
  const posts = await client.fetch<RawPost[]>(postsQuery);

  const display: DisplayPost[] = posts.map((p) => ({
    slug: p.slug,
    title: p.title,
    excerpt: p.excerpt ?? '',
    category: p.category ?? 'Santé',
    author: p.author ?? 'Équipe NEO',
    date: formatDateFR(p.publishedAt),
    image: p.mainImage
      ? urlForImage(p.mainImage).width(800).height(500).fit('crop').url()
      : DEFAULT_IMAGE,
  }));

  return <Blog posts={display} />;
}
