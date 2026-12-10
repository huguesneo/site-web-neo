/**
 * Pages individuelles des naturopathes (/equipe/[slug]).
 *
 * La photo, le rôle, la biographie et les spécialités viennent de TEAM_MEMBERS
 * (constants.ts), la même source que /equipe. Ce fichier n'ajoute que le SEO
 * de chaque page et les informations à compléter.
 *
 * Formation et expérience : laissées vides tant qu'elles ne sont pas fournies
 * par la personne. Une section vide n'est pas affichée sur la page.
 * Ne rien inventer ici.
 */
import { TEAM_MEMBERS } from '../constants';
import type { TeamMember } from '../types';

export interface InfoNaturopathe {
  /** id dans TEAM_MEMBERS */
  id: string;
  /** Segment d'URL : /equipe/<slug> */
  slug: string;
  title: string;
  description: string;
  h1: string;
  /** Slugs des fiches « auteur » correspondantes dans Sanity (articles du blogue). */
  auteursSanity: string[];
  /** Diplômes et formations, tels que fournis par la personne. Vide = à compléter. */
  formation: string[];
  /** Expérience professionnelle, telle que fournie par la personne. Vide = à compléter. */
  experience: string;
}

export const INFOS_NATUROPATHES: InfoNaturopathe[] = [
  {
    id: 'hugues',
    slug: 'hugues-pugliese',
    title: 'Hugues Pugliese, naturopathe à Brossard | NEO Performance',
    description:
      "Hugues Pugliese, fondateur et naturopathe de NEO Performance à Brossard : optimisation métabolique, système nerveux et programmes durables.",
    h1: 'Hugues Pugliese, naturopathe et fondateur de NEO Performance',
    auteursSanity: ['hugues-pugliese'],
    formation: [],
    experience: '',
  },
  {
    id: 'thibault',
    slug: 'thibault-van-elsue',
    title: 'Thibault Van Elsue, naturopathe à Brossard | NEO Performance',
    description:
      'Thibault Van Elsue, naturopathe et ostéopathe chez NEO Performance à Brossard : stress et récupération, équilibre hormonal et santé métabolique.',
    h1: 'Thibault Van Elsue, naturopathe et ostéopathe',
    auteursSanity: ['thibault-van-elsue'],
    formation: [],
    experience: '',
  },
  {
    id: 'jessica',
    slug: 'jessica-emond',
    title: 'Jessica Emond, naturopathe à Brossard | NEO Performance',
    description:
      "Jessica Emond, naturopathe chez NEO Performance à Brossard : accompagnement des femmes en période postnatale et des familles, stress et énergie.",
    h1: 'Jessica Emond, naturopathe',
    auteursSanity: ['jessica-emond'],
    formation: [],
    experience: '',
  },
  {
    id: 'tamara',
    slug: 'tamara-ovayan',
    title: 'Tamara Ovayan, naturopathe à Brossard | NEO Performance',
    description:
      'Tamara Ovayan, naturopathe chez NEO Performance à Brossard : hormones féminines, stress chronique, digestion et flexibilité alimentaire.',
    h1: 'Tamara Ovayan, naturopathe',
    auteursSanity: ['tamara-ovayan'],
    formation: [],
    experience: '',
  },
  {
    id: 'brice',
    slug: 'brice-duvalet',
    title: 'Brice Duvalet, naturothérapeute | NEO Performance',
    description:
      'Brice Duvalet, naturothérapeute chez NEO Performance à Brossard : digestion, gestion du cortisol et mindset, avec une approche sans rigidité.',
    h1: 'Brice Duvalet, naturothérapeute',
    // Le nom est écrit « Duvallet » dans Sanity et « Duvalet » sur /equipe.
    auteursSanity: ['brice-duvallet', 'brice-duvalet'],
    formation: [],
    experience: '',
  },
];

export type Naturopathe = InfoNaturopathe & { membre: TeamMember };

export const NATUROPATHES: Naturopathe[] = INFOS_NATUROPATHES.map((info) => {
  const membre = TEAM_MEMBERS.find((m) => m.id === info.id);
  if (!membre) throw new Error(`Membre introuvable dans TEAM_MEMBERS : ${info.id}`);
  return { ...info, membre };
});

/** Page d'un membre de l'équipe (undefined pour les membres sans page). */
export function pageMembre(id: string): string | undefined {
  const n = INFOS_NATUROPATHES.find((x) => x.id === id);
  return n ? `/equipe/${n.slug}` : undefined;
}

/** Page d'un auteur du blogue, d'après le slug de sa fiche Sanity. */
export function pageAuteur(slugSanity?: string): string | undefined {
  if (!slugSanity) return undefined;
  const n = INFOS_NATUROPATHES.find((x) => x.auteursSanity.includes(slugSanity));
  return n ? `/equipe/${n.slug}` : undefined;
}
