import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import Button from '@/components/Button';
import { NATUROPATHES } from '@/data/naturopathes';
import { client } from '@/sanity/lib/client';
import { groq } from 'next-sanity';
import { pageMetadata, SITE_NAME, SITE_URL } from '@/lib/seo';

// Les articles du blogue de la personne se mettent à jour sans redéploiement.
export const revalidate = 600;
export const dynamicParams = false;

export function generateStaticParams() {
  return NATUROPATHES.map((n) => ({ slug: n.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const n = NATUROPATHES.find((x) => x.slug === slug);
  if (!n) return {};
  return pageMetadata({
    title: n.title,
    description: n.description,
    path: `/equipe/${n.slug}`,
    image: { url: n.membre.image, alt: `${n.membre.name}, ${n.membre.role} chez ${SITE_NAME}` },
  });
}

interface Article {
  title: string;
  slug: string;
  excerpt?: string;
}

const articlesQuery = groq`
  *[_type == "post" && defined(slug.current) && !(_id in path("drafts.**")) && author->slug.current in $auteurs]
    | order(publishedAt desc)[0...4] { title, "slug": slug.current, excerpt }
`;

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const n = NATUROPATHES.find((x) => x.slug === slug);
  if (!n) notFound();
  const { membre } = n;
  const url = `${SITE_URL}/equipe/${n.slug}`;

  let articles: Article[] = [];
  try {
    articles = await client.fetch<Article[]>(articlesQuery, { auteurs: n.auteursSanity });
  } catch {
    // Sanity indisponible : la page s'affiche sans la liste d'articles.
  }

  // Association professionnelle, ex. « Membre ANPQ · ND-1885 » → « ANPQ ».
  const association = membre.accreditation?.match(/Membre\s+([A-ZÉ]+)/)?.[1];
  const specialites = [membre.specialty.trim(), ...membre.strengths];

  const profilLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url,
    mainEntity: {
      '@type': 'Person',
      name: membre.name,
      jobTitle: membre.role,
      description: membre.bio,
      image: membre.image,
      url,
      worksFor: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
      knowsAbout: specialites,
      ...(association ? { memberOf: { '@type': 'Organization', name: association } } : {}),
    },
  };
  const filAriane = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: 'Équipe', item: `${SITE_URL}/equipe` },
      { '@type': 'ListItem', position: 3, name: membre.name, item: url },
    ],
  };

  return (
    <article className="bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(profilLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(filAriane) }} />

      <header className="bg-gray-50 pt-28 pb-16">
        <div className="container mx-auto px-4 max-w-5xl">
          <nav aria-label="Fil d'Ariane" className="mb-8">
            <ol className="flex items-center flex-wrap gap-1.5 text-xs text-gray-400 font-semibold">
              <li><Link href="/" className="hover:text-neo transition-colors">Accueil</Link></li>
              <ChevronRight size={13} className="text-gray-300" />
              <li><Link href="/equipe" className="hover:text-neo transition-colors">Équipe</Link></li>
              <ChevronRight size={13} className="text-gray-300" />
              <li className="text-gray-700">{membre.name}</li>
            </ol>
          </nav>

          <div className="grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-10 items-center">
            <div className="aspect-[3/4] rounded-3xl overflow-hidden shadow-xl bg-gray-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={membre.image}
                alt={`${membre.name}, ${membre.role.toLowerCase()} chez NEO Performance`}
                width={600}
                height={800}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-neo/10 text-neo font-semibold text-sm mb-4">
                {membre.role}
              </span>
              <h1 className="text-4xl md:text-5xl font-bold text-gray-900 leading-tight mb-4">{n.h1}</h1>
              <p className="text-lg text-gray-600 mb-4">{membre.specialty.trim()}</p>
              {membre.accreditation && (
                <p className="inline-block rounded-full bg-neo/10 px-3 py-1 text-xs font-bold tracking-wide text-neo-700">
                  {membre.accreditation}
                </p>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 max-w-3xl py-16 space-y-14">
        <section>
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-5">Biographie</h2>
          <p className="text-gray-600 leading-relaxed text-lg">{membre.bio}</p>
        </section>

        <section>
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-5">Spécialités</h2>
          <ul className="space-y-3">
            {specialites.map((s) => (
              <li key={s} className="flex items-center gap-3 text-gray-700">
                <span className="w-6 h-6 rounded-full bg-neo/15 flex items-center justify-center shrink-0">
                  <Check size={14} className="text-neo" />
                </span>
                {s}
              </li>
            ))}
          </ul>
        </section>

        {/* Formation et expérience : affichées seulement une fois fournies (data/naturopathes.ts). */}
        {n.formation.length > 0 && (
          <section>
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-5">Formation</h2>
            <ul className="space-y-2 text-gray-600">
              {n.formation.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </section>
        )}
        {n.experience && (
          <section>
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-5">Expérience</h2>
            <p className="text-gray-600 leading-relaxed">{n.experience}</p>
          </section>
        )}

        {articles.length > 0 && (
          <section>
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-5">
              Articles de {membre.name.split(' ')[0]}
            </h2>
            <ul className="space-y-4">
              {articles.map((a) => (
                <li key={a.slug}>
                  <Link
                    href={`/blog/${a.slug}`}
                    className="group block rounded-2xl border border-gray-200 p-5 hover:border-neo/40 transition-colors"
                  >
                    <span className="flex items-center justify-between gap-4 font-bold text-gray-900 group-hover:text-neo">
                      {a.title}
                      <ArrowRight size={18} className="shrink-0 text-neo" />
                    </span>
                    {a.excerpt && <span className="mt-2 block text-sm text-gray-500 line-clamp-2">{a.excerpt}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-gray-600">
          <Link href="/equipe" className="font-semibold text-neo hover:underline">
            Voir toute l&apos;équipe
          </Link>
        </p>
      </div>

      <section className="bg-neo-50 py-20">
        <div className="container mx-auto px-4 max-w-2xl text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Commence par une rencontre découverte</h2>
          <p className="text-gray-600 mb-8">
            Un appel gratuit de 45 minutes, en ligne, pour faire le point sur ta situation avec une naturopathe de
            l&apos;équipe.
          </p>
          <Button to="/consultation" variant="primary">
            Réserver ma rencontre découverte
          </Button>
        </div>
      </section>
    </article>
  );
}
