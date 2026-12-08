/*
  Postes affichés dans la section Carrières (/carrieres).

  Pour AJOUTER un poste : copier un bloc { ... } de la liste et changer les
  valeurs. Le slug devient l'adresse de la page : /carrieres/<slug>
  (minuscules, sans accents ni espaces, mots séparés par des tirets).

  Pour FERMER un poste sans le supprimer : mettre `actif: false`.
  Pour le RETIRER : supprimer son bloc.

  `dateLimite` est facultative, au format AAAA-MM-JJ (ex. '2027-01-31').
  Si elle est remplie, elle s'affiche sur la page du poste, et le poste se
  masque de lui-même le lendemain de cette date (heure de Montréal ; le site
  se met à jour dans l'heure qui suit).

  La description est découpée en sections : un titre, puis des paragraphes
  et/ou une liste à puces.
*/

export interface SectionDescription {
  titre: string;
  paragraphes?: string[];
  puces?: string[];
}

export interface Poste {
  slug: string;
  titre: string;
  type: string;
  lieu: string;
  salaire: string;
  /** Une phrase, affichée sur la carte de /carrieres. */
  resume: string;
  description: SectionDescription[];
  actif: boolean;
  /** Facultative, format AAAA-MM-JJ. */
  dateLimite?: string;
}

export const POSTES: Poste[] = [
  {
    slug: 'adjoint-administratif',
    titre: 'Adjoint(e) administratif(ve)',
    type: 'Permanent, temps plein',
    lieu: 'Brossard',
    salaire: '26 $ à 28 $ de l\'heure',
    resume:
      'Premier point de contact de la clinique et personne de référence de l\'équipe pour les questions administratives.',
    actif: true,
    description: [
      {
        titre: 'À propos du poste',
        paragraphes: [
          'En tant qu\'adjoint(e) administratif(ve), vous êtes le premier point de contact de la clinique pour nos clients et la personne de référence de l\'équipe pour les questions administratives. Vous veillez au bon fonctionnement de la clinique au quotidien.',
        ],
      },
      {
        titre: 'Responsabilités',
        puces: [
          'Répondre aux appels et accueillir les clients à la clinique',
          'Préparer et emballer les commandes de suppléments destinées à l\'expédition',
          'Gérer les rendez-vous, les courriels et les dossiers clients dans notre CRM (GoHighLevel)',
          'Soutenir l\'équipe dans ses besoins administratifs',
          'Utiliser nos outils d\'intelligence artificielle pour simplifier les tâches répétitives',
        ],
      },
      {
        titre: 'Profil recherché',
        puces: [
          'Au moins 2 ans d\'expérience en administration, en service à la clientèle ou en coordination',
          'Autonomie et sens de l\'initiative : vous réglez les problèmes sans attendre qu\'on vous dise quoi faire',
          'Aisance avec la technologie et facilité à apprendre de nouveaux logiciels',
          'Capacité à gérer plusieurs priorités en gardant votre calme',
          'Excellente maîtrise du français, à l\'oral et à l\'écrit',
        ],
      },
      {
        titre: 'Conditions',
        puces: [
          'Salaire de 26 $ à 28 $ de l\'heure, selon l\'expérience',
          'Poste permanent à temps plein, 40 heures par semaine',
          'Horaire de jour, du lundi au vendredi',
          'Rabais sur nos programmes et nos suppléments',
          'Une petite équipe où votre contribution est reconnue',
          'Des outils technologiques et d\'intelligence artificielle pour travailler plus efficacement',
        ],
      },
      {
        titre: 'Pour postuler',
        paragraphes: [
          'Remplissez le formulaire ci-dessous. Dans le champ prévu à cet effet, décrivez brièvement une situation où vous avez pris l\'initiative de régler un problème.',
        ],
      },
    ],
  },
];
