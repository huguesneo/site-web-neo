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

  `listeDestinataires` est facultative. Avec 'ventes', les candidatures à ce
  poste partent seulement aux adresses de la variable Netlify
  CARRIERES_DESTINATAIRES_VENTES, au lieu de CARRIERES_DESTINATAIRES.
  Aucune adresse courriel ici : le dépôt est public.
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
  /** Facultative. 'ventes' : envoi à CARRIERES_DESTINATAIRES_VENTES (voir plus haut). */
  listeDestinataires?: 'ventes';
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
          'Une équipe où votre contribution est reconnue',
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
  {
    slug: 'naturopathe',
    titre: 'Naturopathe',
    type: 'Temps plein ou temps partiel',
    lieu: 'Brossard et en ligne',
    salaire: "Rémunération selon l'expérience",
    resume:
      "Accompagner nos clients dans l'optimisation de leur métabolisme, de leurs hormones et de leur composition corporelle, en clinique et en ligne.",
    actif: true,
    description: [
      {
        titre: 'À propos du poste',
        paragraphes: [
          "En tant que naturopathe chez NEO Performance, vous accompagnez nos clients dans l'optimisation de leur santé métabolique, hormonale et digestive, ainsi que de leur composition corporelle. Vous appliquez l'approche NEO et travaillez main dans la main avec nos conseillers et notre personnel de soutien.",
        ],
      },
      {
        titre: 'Responsabilités',
        puces: [
          'Mener des consultations en clinique à Brossard et en ligne',
          "Évaluer chaque client et bâtir son plan selon l'approche NEO : gestion du cortisol, digestion et équilibre hormonal",
          'Assurer le suivi de vos clients tout au long de leur programme',
          'Tenir les dossiers clients à jour dans nos outils',
          'Participer à la création de contenu éducatif : capsules, articles et vidéos',
        ],
      },
      {
        titre: 'Profil recherché',
        puces: [
          "Diplôme en naturopathie et membre d'une association professionnelle reconnue",
          'Intérêt marqué pour le métabolisme, les hormones et la composition corporelle',
          "Aisance en consultation virtuelle et devant la caméra",
          "Écoute, rigueur et sens de l'organisation",
          "Excellente maîtrise du français, à l'oral et à l'écrit",
        ],
      },
      {
        titre: 'Conditions',
        puces: [
          "Rémunération selon l'expérience",
          'Consultations en clinique à Brossard et en ligne',
          'Rabais sur nos programmes et nos suppléments',
          'Une équipe multidisciplinaire et des protocoles éprouvés',
          "Des outils technologiques et d'intelligence artificielle pour travailler plus efficacement",
        ],
      },
      {
        titre: 'Pour postuler',
        paragraphes: [
          "Remplissez le formulaire ci-dessous. Dans le champ prévu à cet effet, décrivez brièvement une situation où vous avez pris l'initiative de régler un problème. Une courte vidéo de présentation est facultative, mais elle nous aide à mieux vous connaître.",
        ],
      },
    ],
  },
  {
    slug: 'coordonnateur-premiers-contacts',
    listeDestinataires: 'ventes',
    titre: 'Coordonnateur(trice) des premiers contacts',
    type: 'Temps plein',
    lieu: 'Brossard',
    salaire: "Rémunération selon l'expérience",
    resume:
      "La première voix de NEO Performance pour les personnes qui s'intéressent à nos programmes : vous les joignez et leur réservez une rencontre.",
    actif: true,
    description: [
      {
        titre: 'À propos du poste',
        paragraphes: [
          "Vous êtes la première personne à qui parlent les gens qui s'intéressent à NEO Performance. Vous les joignez rapidement, vous prenez le temps de comprendre leur situation et vous leur réservez une rencontre avec un conseiller aux inscriptions.",
        ],
      },
      {
        titre: 'Responsabilités',
        puces: [
          'Joindre rapidement les personnes qui nous écrivent ou remplissent un formulaire, par téléphone, texto, courriel ou message',
          'Poser les bonnes questions pour comprendre leur situation et leurs objectifs',
          'Réserver les rencontres avec nos conseillers aux inscriptions',
          'Faire les relances et confirmer les rendez-vous',
          'Tenir chaque dossier à jour dans notre CRM (GoHighLevel)',
        ],
      },
      {
        titre: 'Profil recherché',
        puces: [
          'Une expérience en service à la clientèle, en prise de rendez-vous ou en développement des affaires est un atout',
          "Aisance au téléphone et à l'écrit, avec un ton chaleureux et naturel",
          'Persévérance et rigueur dans les suivis',
          'Intérêt pour la santé et le mieux-être',
          "Excellente maîtrise du français, à l'oral et à l'écrit",
        ],
      },
      {
        titre: 'Conditions',
        puces: [
          "Rémunération selon l'expérience",
          'Rabais sur nos programmes et nos suppléments',
          'Une équipe où votre contribution est reconnue',
          "Des outils technologiques et d'intelligence artificielle pour travailler plus efficacement",
        ],
      },
      {
        titre: 'Pour postuler',
        paragraphes: [
          "Remplissez le formulaire ci-dessous. Dans le champ prévu à cet effet, décrivez brièvement une situation où vous avez pris l'initiative de régler un problème. Une courte vidéo de présentation est facultative, mais elle nous aide à mieux vous connaître.",
        ],
      },
    ],
  },
  {
    slug: 'conseiller-inscriptions',
    listeDestinataires: 'ventes',
    titre: 'Conseiller(ère) aux inscriptions',
    type: 'Temps plein',
    lieu: 'Brossard',
    salaire: "Rémunération selon l'expérience",
    resume:
      'Rencontrer les personnes qui envisagent un programme NEO, comprendre leur situation et les aider à prendre une décision éclairée.',
    actif: true,
    description: [
      {
        titre: 'À propos du poste',
        paragraphes: [
          "Vous rencontrez les personnes qui envisagent de se joindre à un programme NEO Performance. Vous écoutez leur situation, vous leur expliquez notre approche et vous les aidez à prendre une décision éclairée. Votre rôle : conseiller, pas pousser.",
        ],
      },
      {
        titre: 'Responsabilités',
        puces: [
          'Mener les rencontres avec les personnes intéressées, en clinique ou en vidéo',
          "Comprendre leur situation, leurs objectifs et ce qui les a freinées jusqu'ici",
          'Présenter nos programmes avec clarté et honnêteté',
          "Accompagner chaque personne jusqu'à son inscription et assurer une transition fluide vers son naturopathe",
          'Faire les suivis et tenir les dossiers à jour dans notre CRM (GoHighLevel)',
        ],
      },
      {
        titre: 'Profil recherché',
        puces: [
          'Expérience en vente-conseil, idéalement dans le domaine de la santé ou des services',
          "Grande capacité d'écoute et aisance à mener une conversation",
          'Une approche humaine : vous cherchez la bonne solution pour la personne',
          'Intérêt pour la santé, le métabolisme et la nutrition',
          "Excellente maîtrise du français, à l'oral et à l'écrit",
        ],
      },
      {
        titre: 'Conditions',
        puces: [
          "Rémunération selon l'expérience",
          'Rabais sur nos programmes et nos suppléments',
          'Une équipe où votre contribution est reconnue',
          "Des outils technologiques et d'intelligence artificielle pour travailler plus efficacement",
        ],
      },
      {
        titre: 'Pour postuler',
        paragraphes: [
          "Remplissez le formulaire ci-dessous. Dans le champ prévu à cet effet, décrivez brièvement une situation où vous avez pris l'initiative de régler un problème. Une courte vidéo de présentation est facultative, mais elle nous aide à mieux vous connaître.",
        ],
      },
    ],
  },
  {
    slug: 'gestionnaire-communaute-contenu',
    titre: 'Gestionnaire de communauté et contenu',
    type: 'Temps plein ou temps partiel',
    lieu: 'Brossard',
    salaire: "Rémunération selon l'expérience",
    resume:
      'Planifier, filmer, monter et publier le contenu de NEO Performance sur les réseaux sociaux, et faire vivre notre communauté.',
    actif: true,
    description: [
      {
        titre: 'À propos du poste',
        paragraphes: [
          'Vous donnez une voix à NEO Performance sur les réseaux sociaux. Vous planifiez, créez et montez le contenu qui fait connaître notre approche, et vous faites vivre notre communauté au quotidien.',
        ],
      },
      {
        titre: 'Responsabilités',
        puces: [
          'Planifier le calendrier de publication : Instagram, Facebook, TikTok et YouTube',
          "Filmer et monter des vidéos courtes avec l'équipe : Reels, TikTok et Shorts",
          'Concevoir des visuels et des carrousels',
          'Animer notre groupe Facebook et répondre aux commentaires et aux messages',
          'Suivre les statistiques et proposer des améliorations',
        ],
      },
      {
        titre: 'Profil recherché',
        puces: [
          'Expérience en création de contenu ou en gestion de réseaux sociaux, avec des réalisations à nous montrer',
          "Maîtrise d'un logiciel de montage vidéo (CapCut, Premiere Pro ou autre) et d'un outil de design (Canva ou autre)",
          "Créativité, sens de l'image et du rythme",
          'Intérêt pour la santé et le mieux-être',
          'Excellente maîtrise du français écrit',
        ],
      },
      {
        titre: 'Conditions',
        puces: [
          "Rémunération selon l'expérience",
          'Rabais sur nos programmes et nos suppléments',
          'Une équipe où votre contribution est reconnue',
          "Des outils technologiques et d'intelligence artificielle pour travailler plus efficacement",
        ],
      },
      {
        titre: 'Pour postuler',
        paragraphes: [
          "Remplissez le formulaire ci-dessous. Dans le champ prévu à cet effet, décrivez brièvement une situation où vous avez pris l'initiative de régler un problème. Ajoutez dans votre CV des liens vers vos réalisations. Une courte vidéo de présentation est facultative, mais elle nous aide à mieux vous connaître.",
        ],
      },
    ],
  },
];
