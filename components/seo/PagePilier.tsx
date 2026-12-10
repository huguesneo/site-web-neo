import { groq } from 'next-sanity';
import PageContenu, { ArticleLie } from '@/components/seo/PageContenu';
import { client } from '@/sanity/lib/client';
import { NATUROPATHES } from '@/data/naturopathes';
import type { PagePilier as Pilier } from '@/data/pagesPiliers';

// Page pilier : contenu de data/pagesPiliers.ts, auteur naturopathe (lien vers
// sa page /equipe/[slug]) et liste des articles du blogue sur le même sujet.

const titresQuery = groq`
  *[_type == "post" && slug.current in $slugs && !(_id in path("drafts.**"))] { "slug": slug.current, title }
`;

export default async function PagePilier({ pilier }: { pilier: Pilier }) {
  const auteur = NATUROPATHES.find((n) => n.id === pilier.auteur);
  if (!auteur) throw new Error(`Auteur introuvable : ${pilier.auteur}`);

  let articles: ArticleLie[] = [];
  try {
    const titres = await client.fetch<{ slug: string; title: string }[]>(titresQuery, { slugs: pilier.articles });
    const parSlug = new Map(titres.map((t) => [t.slug, t.title]));
    // Ordre défini dans data/pagesPiliers.ts ; un article dépublié disparaît de la liste.
    articles = pilier.articles
      .filter((s) => parSlug.has(s))
      .map((s) => ({ slug: s, titre: parSlug.get(s)! }));
  } catch {
    // Sanity indisponible : la page s'affiche sans la liste d'articles.
  }

  return (
    <PageContenu
      contenu={pilier}
      articles={articles}
      auteur={{
        nom: auteur.membre.name,
        role: auteur.membre.role,
        href: `/equipe/${auteur.slug}`,
        image: auteur.membre.image,
      }}
    />
  );
}
