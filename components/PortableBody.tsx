import { PortableText, type PortableTextComponents } from '@portabletext/react';
import { urlForImage } from '@/sanity/lib/image';

const components: PortableTextComponents = {
  types: {
    image: ({ value }) => {
      if (!value?.asset) return null;
      const url = urlForImage(value).width(1200).fit('max').url();
      return (
        <img
          src={url}
          alt={value.alt || ''}
          loading="lazy"
          className="rounded-2xl my-8 w-full"
        />
      );
    },
  },
  // La page de l'article affiche déjà le titre en H1 : un éventuel « h1 »
  // dans le contenu Sanity est rendu en H2 pour garder un seul H1 par page.
  block: {
    h1: ({ children }) => <h2>{children}</h2>,
  },
  marks: {
    link: ({ value, children }) => {
      const href = value?.href || '#';
      const external = href.startsWith('http');
      return (
        <a
          href={href}
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {children}
        </a>
      );
    },
  },
};

export default function PortableBody({ value }: { value: unknown }) {
  return <PortableText value={value as never} components={components} />;
}
