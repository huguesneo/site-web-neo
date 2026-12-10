import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Clock, Calendar } from 'lucide-react';
import Section from '@/components/Section';
import Button from '@/components/Button';
import PortableBody from '@/components/PortableBody';
import MedicalDisclaimer from '@/components/MedicalDisclaimer';
import { client } from '@/sanity/lib/client';
import { postQuery, postSlugsQuery } from '@/sanity/lib/queries';
import { urlForImage } from '@/sanity/lib/image';
import { formatDateFR, estimateReadTime } from '@/sanity/lib/utils';
import { extractFaqFromBody, buildFaqJsonLd } from '@/sanity/lib/faq';
import { extractMetaDescription } from '@/sanity/lib/meta';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';
import { pageAuteur } from '@/data/naturopathes';
import { pilierDeLArticle } from '@/data/pagesPiliers';

export const revalidate = 60;

interface PostData {
  _id: string;
  title: string;
  seoTitle?: string;
  slug: string;
  excerpt?: string;
  publishedAt?: string;
  mainImage?: Parameters<typeof urlForImage>[0];
  body?: { _type?: string; style?: string; listItem?: string; children?: { text?: string }[] }[];
  category?: string;
  author?: {
    name: string;
    slug?: string;
    role?: string;
    image?: Parameters<typeof urlForImage>[0];
    bio?: string;
  };
  related?: RelatedPost[] | null;
  sameCategory?: RelatedPost[];
  recent?: RelatedPost[];
}

interface RelatedPost {
  _id: string;
  title: string;
  slug: string;
  excerpt?: string;
  mainImage?: Parameters<typeof urlForImage>[0];
  category?: string;
}

/** Deux articles liés : choix manuel dans Sanity, puis même catégorie, puis récents. */
function pickRelated(post: PostData): RelatedPost[] {
  const seen = new Set<string>();
  const out: RelatedPost[] = [];
  for (const p of [...(post.related ?? []), ...(post.sameCategory ?? []), ...(post.recent ?? [])]) {
    if (!p?.slug || p._id === post._id || seen.has(p._id)) continue;
    seen.add(p._id);
    out.push(p);
    if (out.length === 2) break;
  }
  return out;
}

export async function generateStaticParams() {
  const slugs = await client.fetch<{ slug: string }[]>(postSlugsQuery);
  return slugs.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await client.fetch<PostData | null>(postQuery, { slug });
  if (!post) return { title: 'Article non trouvé' };

  // OG : on force le JPEG — certains crawlers sociaux gèrent mal AVIF/WebP.
  const image = post.mainImage ? urlForImage(post.mainImage).width(1200).height(630).fit('crop').format('jpg').url() : undefined;
  // Le titre SEO (60 caractères max) est utilisé tel quel, sans le suffixe
  // « | NEO Performance » du gabarit, pour ne pas dépasser la limite.
  const title = post.seoTitle || post.title;
  const description = extractMetaDescription(post.body, post.excerpt);

  return {
    title: post.seoTitle ? { absolute: post.seoTitle } : post.title,
    description,
    alternates: { canonical: `https://www.neoperformance.ca/blog/${post.slug}` },
    openGraph: {
      title,
      description,
      url: `https://www.neoperformance.ca/blog/${post.slug}`,
      type: 'article',
      locale: 'fr_CA',
      publishedTime: post.publishedAt,
      images: [image ? { url: image, width: 1200, height: 630 } : DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image ?? DEFAULT_OG_IMAGE.url],
    },
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await client.fetch<PostData | null>(postQuery, { slug });
  if (!post) notFound();

  const image = post.mainImage ? urlForImage(post.mainImage).width(1600).fit('max').url() : null;
  // Même source, mais bornée à 1200 px : next/image régénère de toute façon le
  // srcset par taille d'écran, inutile de lui fournir un original de 1600 px.
  const heroImage = post.mainImage ? urlForImage(post.mainImage).width(1200).fit('max').url() : null;
  const authorImage = post.author?.image ? urlForImage(post.author.image).width(96).height(96).fit('crop').url() : null;
  const readTime = estimateReadTime(post.body);
  const faqJsonLd = buildFaqJsonLd(extractFaqFromBody(post.body));
  const metaDescription = extractMetaDescription(post.body, post.excerpt);
  const related = pickRelated(post);
  const pilier = pilierDeLArticle(slug);
  const lienAuteur = pageAuteur(post.author?.slug);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: metaDescription,
    image: image ? [image] : undefined,
    datePublished: post.publishedAt,
    author: {
      '@type': 'Person',
      name: post.author?.name,
      ...(lienAuteur ? { url: `https://www.neoperformance.ca${lienAuteur}` } : {}),
    },
    publisher: { '@type': 'Organization', name: 'NEO Performance' },
    mainEntityOfPage: `https://www.neoperformance.ca/blog/${post.slug}`,
  };

  return (
    <article className="pt-24 min-h-screen bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {faqJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      )}

      {/* Header */}
      <div className="container mx-auto px-4 max-w-4xl mb-12">
        <Link href="/blog" className="inline-flex items-center text-gray-500 hover:text-neo mb-8 transition-colors">
          <ArrowLeft size={18} className="mr-2" /> Retour aux articles
        </Link>

        {post.category && (
          <div className="mb-6 flex gap-3">
            <span className="bg-neo/10 text-neo px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
              {post.category}
            </span>
          </div>
        )}

        <h1 className="text-3xl md:text-5xl font-bold text-gray-900 mb-8 leading-tight">{post.title}</h1>

        <div className="flex items-center justify-between border-y border-gray-100 py-6">
          <div className="flex items-center gap-4">
            {authorImage && (
              <img src={authorImage} alt={post.author?.name || ''} className="w-12 h-12 rounded-full object-cover shadow-sm" loading="lazy" />
            )}
            <div>
              <p className="font-bold text-gray-900 text-sm">
                {lienAuteur ? (
                  <Link href={lienAuteur} rel="author" className="hover:text-neo hover:underline transition-colors">
                    {post.author?.name}
                  </Link>
                ) : (
                  post.author?.name
                )}
              </p>
              {post.author?.role && <p className="text-xs text-gray-500">{post.author.role}</p>}
            </div>
          </div>
          <div className="flex flex-col items-end text-xs text-gray-500 gap-1">
            {post.publishedAt && <span className="flex items-center gap-1"><Calendar size={12} /> {formatDateFR(post.publishedAt)}</span>}
            <span className="flex items-center gap-1"><Clock size={12} /> {readTime} de lecture</span>
          </div>
        </div>

        <MedicalDisclaimer />
      </div>

      {/* Featured Image — image LCP de l'article : priorité haute, srcset responsive. */}
      {heroImage && (
        <div className="container mx-auto px-4 max-w-5xl mb-16">
          <div className="relative aspect-[21/9] rounded-3xl overflow-hidden shadow-xl">
            <Image
              src={heroImage}
              alt={post.title}
              fill
              priority
              fetchPriority="high"
              sizes="(max-width: 768px) 100vw, 1024px"
              className="object-cover"
            />
          </div>
        </div>
      )}

      {/* Content */}
      <div className="container mx-auto px-4 max-w-3xl">
        <div
          className="prose prose-lg prose-gray max-w-none
            prose-headings:font-bold prose-headings:text-gray-900
            prose-p:text-gray-600 prose-p:leading-relaxed
            prose-a:text-neo prose-a:no-underline hover:prose-a:underline
            prose-strong:text-gray-900 prose-strong:font-bold
            prose-ul:list-disc prose-ul:pl-5
            prose-li:marker:text-neo"
        >
          <PortableBody value={post.body} />
        </div>
      </div>

      {/* Liens internes : 2 articles liés + l'approche NEO */}
      <nav aria-labelledby="pour-aller-plus-loin" className="container mx-auto px-4 max-w-3xl mt-16">
        <h2 id="pour-aller-plus-loin" className="text-2xl font-bold text-gray-900 mb-6">Pour aller plus loin</h2>
        {pilier && (
          <p className="mb-6 rounded-2xl bg-neo/5 border border-neo/20 p-5 text-gray-700">
            Vue d'ensemble du sujet :{' '}
            <Link href={pilier.path} className="inline-flex items-center gap-1 font-semibold text-neo hover:underline">
              {pilier.label} <ArrowRight size={16} />
            </Link>
          </p>
        )}
        {related.length > 0 && (
          <ul className="grid sm:grid-cols-2 gap-4 mb-6">
            {related.map((r) => (
              <li key={r._id}>
                <Link
                  href={`/blog/${r.slug}`}
                  className="group block h-full rounded-2xl border border-gray-100 p-5 hover:border-neo/40 hover:shadow-md transition-all"
                >
                  {r.category && (
                    <span className="text-neo text-xs font-bold uppercase tracking-wider">{r.category}</span>
                  )}
                  <span className="mt-2 block font-bold text-gray-900 leading-snug group-hover:text-neo transition-colors">
                    {r.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="text-gray-600">
          Tu veux comprendre comment on travaille le cortisol, la digestion et les hormones ensemble ?{' '}
          <Link href="/approche" className="inline-flex items-center gap-1 font-semibold text-neo hover:underline">
            Découvre l'approche NEO <ArrowRight size={16} />
          </Link>
        </p>
      </nav>

      {/* CTA */}
      <Section background="light" className="mt-20">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-3xl font-bold mb-4">Besoin d'aller plus loin ?</h2>
          <p className="text-gray-600 mb-8">
            Cet article t'a parlé ? Faisons le point sur ta situation lors d'une rencontre découverte gratuite de 45 minutes.
          </p>
          <Button to="/consultation" variant="primary">Réserver ma rencontre découverte</Button>
        </div>
      </Section>
    </article>
  );
}
