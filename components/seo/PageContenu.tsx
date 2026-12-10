import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import Button from '@/components/Button';
import { SITE_URL } from '@/lib/seo';

// Gabarit des pages de contenu SEO (/programme, /naturopathe-*). Composant
// serveur : tout le texte est dans le HTML initial. Un seul appel à l'action,
// en fin de page, vers la rencontre découverte (/consultation).

/** Texte avec liens internes : « Voir [le programme](/programme). » */
export type Texte = string;

export interface Etape {
  titre: string;
  texte: Texte;
}

export interface SectionContenu {
  h2: string;
  paragraphes?: Texte[];
  puces?: Texte[];
  etapes?: Etape[];
  apres?: Texte[];
}

export interface QuestionReponse {
  q: string;
  /** Texte brut (sans lien) : repris tel quel dans le JSON-LD FAQPage. */
  r: string;
}

/** Auteur affiché sous le H1 (pages piliers). */
export interface AuteurPage {
  nom: string;
  role: string;
  href: string;
  image: string;
}

/** Article du blogue lié à la page. */
export interface ArticleLie {
  titre: string;
  slug: string;
}

export interface ContenuPage {
  path: string;
  surtitre: string;
  h1: string;
  intro: Texte[];
  sections: SectionContenu[];
  faq: QuestionReponse[];
  cta: { h2: string; texte: string };
}

const LIEN = /\[([^\]]+)\]\((\/[^)]*)\)/g;

/** Rend un texte en remplaçant [libellé](/chemin) par un lien interne. */
function Riche({ texte }: { texte: Texte }) {
  const morceaux: React.ReactNode[] = [];
  let dernier = 0;
  for (const m of texte.matchAll(LIEN)) {
    if (m.index! > dernier) morceaux.push(texte.slice(dernier, m.index));
    morceaux.push(
      <Link key={m.index} href={m[2]} className="font-semibold text-neo hover:underline">
        {m[1]}
      </Link>
    );
    dernier = m.index! + m[0].length;
  }
  if (dernier < texte.length) morceaux.push(texte.slice(dernier));
  return <>{morceaux}</>;
}

export default function PageContenu({
  contenu,
  auteur,
  articles,
}: {
  contenu: ContenuPage;
  auteur?: AuteurPage;
  /** Articles du blogue sur le même sujet, listés avant la FAQ. */
  articles?: ArticleLie[];
}) {
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: contenu.faq.map(({ q, r }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: r },
    })),
  };
  const filAriane = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Accueil', item: `${SITE_URL}/` },
      { '@type': 'ListItem', position: 2, name: contenu.h1, item: `${SITE_URL}${contenu.path}` },
    ],
  };

  const articleLd = auteur
    ? {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: contenu.h1,
        mainEntityOfPage: `${SITE_URL}${contenu.path}`,
        author: { '@type': 'Person', name: auteur.nom, jobTitle: auteur.role, url: `${SITE_URL}${auteur.href}` },
        publisher: { '@type': 'Organization', name: 'NEO Performance', url: SITE_URL },
      }
    : null;

  return (
    <article className="bg-white">
      {articleLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(filAriane) }} />

      <header className="bg-gray-50 pt-32 pb-16">
        <div className="container mx-auto px-4 max-w-3xl">
          <span className="text-neo font-bold uppercase tracking-wider text-sm mb-3 block">{contenu.surtitre}</span>
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 leading-tight mb-6">{contenu.h1}</h1>
          {auteur && (
            <div className="flex items-center gap-3 mb-8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={auteur.image} alt="" width={48} height={48} className="w-12 h-12 rounded-full object-cover" />
              <p className="text-sm text-gray-600">
                Par{' '}
                <Link href={auteur.href} rel="author" className="font-bold text-gray-900 hover:text-neo hover:underline">
                  {auteur.nom}
                </Link>
                , {auteur.role.toLowerCase()}
              </p>
            </div>
          )}
          {contenu.intro.map((p, i) => (
            <p key={i} className="text-lg md:text-xl text-gray-600 leading-relaxed mb-4 last:mb-0">
              <Riche texte={p} />
            </p>
          ))}
        </div>
      </header>

      <div className="container mx-auto px-4 max-w-3xl py-16 space-y-14">
        {contenu.sections.map((s) => (
          <section key={s.h2}>
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-5">{s.h2}</h2>
            {s.paragraphes?.map((p, i) => (
              <p key={i} className="text-gray-600 leading-relaxed mb-4">
                <Riche texte={p} />
              </p>
            ))}
            {s.puces && (
              <ul className="space-y-3 mb-4">
                {s.puces.map((p, i) => (
                  <li key={i} className="flex gap-3 text-gray-600 leading-relaxed">
                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-neo" aria-hidden />
                    <span>
                      <Riche texte={p} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {s.etapes && (
              <ol className="relative border-l-2 border-neo/20 ml-3 space-y-8 mb-4">
                {s.etapes.map((e, i) => (
                  <li key={e.titre} className="pl-8 relative">
                    <span className="absolute -left-[17px] top-0 flex h-8 w-8 items-center justify-center rounded-full bg-neo text-sm font-bold text-white">
                      {i + 1}
                    </span>
                    <h3 className="font-bold text-lg text-gray-900 mb-1">{e.titre}</h3>
                    <p className="text-gray-600 leading-relaxed">
                      <Riche texte={e.texte} />
                    </p>
                  </li>
                ))}
              </ol>
            )}
            {s.apres?.map((p, i) => (
              <p key={i} className="text-gray-600 leading-relaxed mb-4">
                <Riche texte={p} />
              </p>
            ))}
          </section>
        ))}

        {articles && articles.length > 0 && (
          <section>
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-5">Nos articles sur ce sujet</h2>
            <ul className="space-y-3">
              {articles.map((a) => (
                <li key={a.slug}>
                  <Link
                    href={`/blog/${a.slug}`}
                    className="group flex items-center justify-between gap-4 rounded-2xl border border-gray-200 p-5 font-bold text-gray-900 hover:border-neo/40 hover:text-neo transition-colors"
                  >
                    {a.titre}
                    <ArrowRight size={18} className="shrink-0 text-neo" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-5">Questions fréquentes</h2>
          <div className="space-y-3">
            {contenu.faq.map(({ q, r }) => (
              <details key={q} className="group rounded-2xl border border-gray-200 p-5 open:border-neo/40">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-gray-900">
                  <h3 className="text-base md:text-lg">{q}</h3>
                  <ArrowRight size={18} className="shrink-0 text-neo transition-transform group-open:rotate-90" />
                </summary>
                <p className="mt-3 text-gray-600 leading-relaxed">{r}</p>
              </details>
            ))}
          </div>
        </section>

      </div>

      <section className="bg-neo-50 py-20">
        <div className="container mx-auto px-4 max-w-2xl text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">{contenu.cta.h2}</h2>
          <p className="text-gray-600 mb-8">{contenu.cta.texte}</p>
          <Button to="/consultation" variant="primary">
            Réserver ma rencontre découverte
          </Button>
        </div>
      </section>
    </article>
  );
}
