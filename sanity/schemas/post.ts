import { defineField, defineType } from 'sanity';

export const post = defineType({
  name: 'post',
  title: 'Article',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Titre',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Adresse URL (slug)',
      type: 'slug',
      description: 'Apparaît dans le lien : neoperformance.ca/blog/mon-article',
      options: { source: 'title', maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'excerpt',
      title: 'Extrait / Résumé',
      type: 'text',
      rows: 3,
      description: 'Court résumé affiché dans la liste et utilisé pour le SEO (méta-description).',
      validation: (rule) => rule.max(200).warning('Idéalement sous 160 caractères pour le SEO.'),
    }),
    defineField({
      name: 'mainImage',
      title: 'Image principale',
      type: 'image',
      options: { hotspot: true },
      fields: [
        defineField({
          name: 'alt',
          title: 'Texte alternatif (SEO / accessibilité)',
          type: 'string',
        }),
      ],
    }),
    defineField({
      name: 'category',
      title: 'Catégorie',
      type: 'reference',
      to: [{ type: 'category' }],
    }),
    defineField({
      name: 'author',
      title: 'Auteur',
      type: 'reference',
      to: [{ type: 'author' }],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'publishedAt',
      title: 'Date de publication',
      type: 'datetime',
      initialValue: () => new Date().toISOString(),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'body',
      title: 'Contenu de l’article',
      type: 'array',
      of: [
        {
          type: 'block',
          styles: [
            { title: 'Paragraphe', value: 'normal' },
            { title: 'Titre H2', value: 'h2' },
            { title: 'Titre H3', value: 'h3' },
            { title: 'Citation', value: 'blockquote' },
          ],
          lists: [
            { title: 'Puces', value: 'bullet' },
            { title: 'Numérotée', value: 'number' },
          ],
          marks: {
            decorators: [
              { title: 'Gras', value: 'strong' },
              { title: 'Italique', value: 'em' },
            ],
            annotations: [
              {
                name: 'link',
                type: 'object',
                title: 'Lien',
                fields: [{ name: 'href', type: 'url', title: 'URL' }],
              },
            ],
          },
        },
        {
          type: 'image',
          options: { hotspot: true },
          fields: [
            defineField({ name: 'alt', title: 'Texte alternatif', type: 'string' }),
          ],
        },
      ],
    }),
    defineField({
      name: 'seoTitle',
      title: 'Titre SEO (optionnel)',
      type: 'string',
      description: 'Si vide, le titre de l’article est utilisé. 60 caractères maximum, mot-clé au début.',
      validation: (rule) => rule.max(60).warning('Google coupe les titres au-delà de 60 caractères.'),
    }),
    defineField({
      name: 'relatedPosts',
      title: 'Articles liés',
      type: 'array',
      of: [{ type: 'reference', to: [{ type: 'post' }] }],
      description:
        'Deux articles affichés sous « Pour aller plus loin ». Si vide, le site choisit des articles de la même catégorie.',
      validation: (rule) => rule.max(2).unique(),
    }),
  ],
  preview: {
    select: { title: 'title', author: 'author.name', media: 'mainImage' },
    prepare({ title, author, media }) {
      return { title, subtitle: author ? `par ${author}` : '', media };
    },
  },
});
