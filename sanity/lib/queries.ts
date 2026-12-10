import { groq } from 'next-sanity';

// Liste des articles publiés (page /blog)
export const postsQuery = groq`
  *[_type == "post" && defined(slug.current)] | order(publishedAt desc) {
    _id,
    title,
    "slug": slug.current,
    excerpt,
    publishedAt,
    mainImage,
    "category": category->title,
    "author": author->name,
    "authorRole": author->role
  }
`;

const relatedCard = `_id, title, "slug": slug.current, excerpt, mainImage, "category": category->title`;

// Un article complet par slug (page /blog/[slug])
export const postQuery = groq`
  *[_type == "post" && slug.current == $slug][0] {
    _id,
    title,
    seoTitle,
    "slug": slug.current,
    excerpt,
    publishedAt,
    mainImage,
    body,
    "category": category->title,
    "author": author->{name, role, image, bio, "slug": slug.current},
    // Liens internes « Pour aller plus loin » : les articles choisis dans
    // Sanity d'abord, puis la même catégorie, puis les plus récents.
    "related": relatedPosts[]->{ ${relatedCard} },
    "sameCategory": *[_type == "post" && defined(slug.current) && !(_id in path("drafts.**")) && _id != ^._id && category._ref == ^.category._ref] | order(publishedAt desc)[0...2]{ ${relatedCard} },
    "recent": *[_type == "post" && defined(slug.current) && !(_id in path("drafts.**")) && _id != ^._id] | order(publishedAt desc)[0...3]{ ${relatedCard} }
  }
`;

// Tous les slugs (pour générer les pages statiques)
export const postSlugsQuery = groq`
  *[_type == "post" && defined(slug.current)]{ "slug": slug.current }
`;
