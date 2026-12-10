import type { ContenuPage } from '@/components/seo/PageContenu';

// Contenu des pages SEO. Règles : français professionnel, aucun tiret
// cadratin, aucune promesse de guérison ni de résultat chiffré, un seul appel
// à l'action (la rencontre découverte, ajouté par le gabarit).
// Liens internes dans le texte : [libellé](/chemin).

export interface PageSeo extends ContenuPage {
  title: string;
  description: string;
}

export const PROGRAMME: PageSeo = {
  path: '/programme',
  title: 'Programme perte de poids de 15 semaines | NEO Performance',
  description:
    'Programme de 15 semaines avec une naturopathe : évaluation métabolique, suivis aux deux semaines, bilans aux semaines 6 et 13. À Brossard ou en ligne.',
  surtitre: 'Le programme NEO',
  h1: 'Programme de perte de poids de 15 semaines avec une naturopathe',
  intro: [
    "Le programme NEO s'adresse surtout aux femmes de 35 à 50 ans qui ont l'impression d'avoir tout essayé. Plutôt que de couper les calories, on évalue ce qui freine ton métabolisme (stress chronique, digestion, hormones) et on agit dans le bon ordre, sur 15 semaines.",
    'Le suivi se fait à la clinique de Brossard ou en ligne, partout au Québec.',
  ],
  sections: [
    {
      h2: 'Le déroulement, semaine par semaine',
      etapes: [
        {
          titre: "Semaine 1 : l'évaluation",
          texte:
            "Une rencontre de 60 à 75 minutes avec ta naturopathe, puis des tests faits à la maison : test de stress sur 180 points, test d'acidité gastrique et test de transit. On part de tes données, pas de suppositions.",
        },
        {
          titre: 'Jours 1 à 14 : le reset métabolique',
          texte:
            "Deux semaines pour calmer l'inflammation, stabiliser la glycémie et installer les bases : repas, sommeil et gestion du stress.",
        },
        {
          titre: 'Semaines 2 à 5 : la mise en place',
          texte:
            "Ta structure alimentaire personnalisée se met en place, avec une rencontre de suivi aux deux semaines pour ajuster ce qui doit l'être.",
        },
        {
          titre: 'Semaine 6 : le premier bilan',
          texte:
            'Nouveaux tests et bilan métabolique. On ajuste la structure alimentaire pour éviter que ton corps plafonne.',
        },
        {
          titre: 'Semaines 7 à 12 : la consolidation',
          texte:
            'Les suivis aux deux semaines continuent. Les nouvelles habitudes deviennent naturelles et le plan se raffine selon ta réponse.',
        },
        {
          titre: "Semaines 13 à 15 : l'autonomie",
          texte:
            'Deuxième bilan métabolique à la semaine 13, puis une stratégie de maintien pour que tu saches quoi faire une fois le programme terminé.',
        },
      ],
    },
    {
      h2: 'Ce qui est inclus',
      puces: [
        "L'évaluation initiale de 60 à 75 minutes et les tests métaboliques",
        'Une rencontre de suivi aux deux semaines avec ta naturopathe',
        'Deux bilans métaboliques, aux semaines 6 et 13',
        "Un accès quotidien à l'équipe par clavardage",
        "L'application NEO et LÉO, l'assistant qui t'aide à appliquer ton plan : recettes, épicerie, choix au restaurant",
        'Une formation en ligne sur le métabolisme et la perte de poids',
        "Des reçus d'assurance en naturopathie",
      ],
    },
    {
      h2: 'À qui s’adresse le programme',
      paragraphes: ['Le programme convient surtout si :'],
      puces: [
        'tu prends du poids au ventre malgré tes efforts;',
        "ton énergie chute en après-midi et les envies de sucre suivent;",
        'ton sommeil, ta digestion ou ton humeur ont changé depuis la quarantaine;',
        'les régimes que tu as essayés donnaient des résultats qui ne duraient pas.',
      ],
      apres: [
        "Il ne remplace pas un suivi médical. Si tu as une condition diagnostiquée ou prends des médicaments, ta naturopathe en tient compte et travaille en complément de ton médecin.",
      ],
    },
    {
      h2: 'Pourquoi 15 semaines',
      paragraphes: [
        "Changer d'habitudes prend du temps, et le corps a besoin de quelques semaines pour s'adapter à une nouvelle structure. Quinze semaines permettent de faire deux bilans complets, d'ajuster le plan en cours de route et de terminer avec une stratégie de maintien, plutôt que de s'arrêter au moment où les changements s'installent.",
        "Pour comprendre la logique derrière l'ordre des étapes (stress, digestion, puis hormones), lis [notre approche](/approche) ou l'article sur [le blocage métabolique après 40 ans](/blog/blocage-metabolique).",
      ],
    },
  ],
  faq: [
    {
      q: 'Est-ce une diète restrictive ?',
      r: "Non. On ne compte pas les calories et on ne retire pas des groupes d'aliments sans raison. Le plan vise à nourrir ton corps correctement pour qu'il sorte du mode survie.",
    },
    {
      q: 'Est-ce seulement pour perdre du poids ?',
      r: "Non. Le programme s'intéresse au métabolisme dans son ensemble : énergie, digestion, stress et équilibre hormonal. Chaque personne réagit différemment, et aucun résultat précis n'est promis.",
    },
    {
      q: 'Le programme peut-il se faire en ligne ?',
      r: "Oui. L'évaluation, les suivis et les bilans peuvent se faire en visioconférence partout au Québec, et les tests se font à la maison. Tu peux aussi venir à la clinique de Brossard.",
    },
    {
      q: 'Est-ce couvert par les assurances ?',
      r: "La plupart des assurances privées remboursent une partie des soins de naturopathie. Tu reçois des reçus pour l'accompagnement; le montant remboursé dépend de ton contrat.",
    },
    {
      q: 'Que se passe-t-il après la semaine 15 ?',
      r: "Tu termines avec une stratégie de maintien adaptée à ton quotidien. L'objectif est que tu sois autonome.",
    },
  ],
  cta: {
    h2: 'Voir si le programme te convient',
    texte:
      "Commence par une rencontre découverte gratuite de 45 minutes, en ligne. On fait le point sur ta situation et on te dit franchement si le programme est adapté.",
  },
};

export const NATUROPATHE_BROSSARD: PageSeo = {
  path: '/naturopathe-brossard',
  title: 'Naturopathe à Brossard : clinique NEO Performance',
  description:
    'Clinique de naturopathie au 7005 boul. Taschereau à Brossard. Évaluation métabolique, perte de poids, hormones et digestion pour les femmes de 35 à 50 ans.',
  surtitre: 'Clinique de Brossard',
  h1: 'Naturopathe à Brossard : une clinique dédiée au métabolisme',
  intro: [
    "NEO Performance est une clinique de naturopathie située au 7005, boulevard Taschereau, à Brossard. Notre équipe accompagne surtout des femmes de 35 à 50 ans qui veulent comprendre pourquoi leur corps ne répond plus comme avant : poids qui s'installe au ventre, fatigue, digestion difficile, sommeil perturbé.",
  ],
  sections: [
    {
      h2: 'Ce qui se passe à la clinique',
      paragraphes: [
        "Chaque accompagnement commence par une évaluation de 60 à 75 minutes. Ta naturopathe fait le tour de ton historique, de ton alimentation, de ton sommeil et de ton niveau de stress, puis te remet des tests à faire à la maison : test de stress sur 180 points, test d'acidité gastrique et test de transit.",
        "Les résultats servent à bâtir un plan dans un ordre précis : d'abord le stress et le cortisol, ensuite la digestion, puis l'équilibre hormonal. C'est le cœur de [notre approche](/approche), déployée sur [un programme de 15 semaines](/programme).",
      ],
    },
    {
      h2: 'Les motifs de consultation les plus fréquents',
      puces: [
        'Prise de poids au ventre malgré une alimentation surveillée',
        'Fatigue en après-midi et envies de sucre',
        'Ballonnements et digestion lente',
        'Changements liés à la périménopause',
        'Stress chronique et sommeil léger',
      ],
    },
    {
      h2: 'Une équipe de naturopathes membres d’associations professionnelles',
      paragraphes: [
        "Nos naturopathes sont membres de l'ANPQ ou du RITMA, ce qui permet de remettre des reçus admissibles aux assurances privées. Tu peux [découvrir l'équipe](/equipe) avant ta première rencontre.",
      ],
    },
    {
      h2: 'Infos pratiques',
      puces: [
        'Adresse : 7005, boulevard Taschereau, bureau 350, Brossard (Québec) J4Z 1A7',
        'Téléphone : 450 486-4006',
        'Heures : lundi au jeudi de 8 h à 17 h, vendredi de 8 h à 12 h',
        'Les suivis peuvent aussi se faire [en ligne](/naturopathe-en-ligne) si tu préfères éviter les déplacements.',
      ],
    },
  ],
  faq: [
    {
      q: 'Faut-il une recommandation médicale pour consulter ?',
      r: "Non, tu peux prendre rendez-vous directement. Si tu as un suivi médical en cours, ta naturopathe en tient compte : son travail se fait en complément, jamais à la place.",
    },
    {
      q: 'Combien de temps dure la première rencontre ?',
      r: "L'évaluation initiale dure de 60 à 75 minutes. Avant, une rencontre découverte gratuite de 45 minutes, en ligne, permet de vérifier si notre approche te convient.",
    },
    {
      q: 'La naturopathie est-elle couverte par les assurances ?',
      r: 'La plupart des assurances privées couvrent une partie des soins de naturopathie. Nos naturopathes remettent des reçus admissibles; le montant remboursé dépend de ton contrat.',
    },
    {
      q: 'Quelles sont les heures de la clinique ?',
      r: 'La clinique est ouverte du lundi au jeudi de 8 h à 17 h et le vendredi de 8 h à 12 h. Elle est fermée la fin de semaine.',
    },
  ],
  cta: {
    h2: 'Commencer par une rencontre découverte',
    texte:
      'La première étape est une rencontre découverte gratuite de 45 minutes, en ligne. On regarde ta situation ensemble avant de planifier ton évaluation à la clinique.',
  },
};

export const NATUROPATHE_RIVE_SUD: PageSeo = {
  path: '/naturopathe-rive-sud',
  title: 'Naturopathe Rive-Sud : perte de poids et hormones',
  description:
    'Naturopathe sur la Rive-Sud de Montréal, à Brossard. Accompagnement en perte de poids, cortisol et hormones, en clinique ou en ligne, près de Longueuil.',
  surtitre: 'Rive-Sud de Montréal',
  h1: 'Naturopathe sur la Rive-Sud : perte de poids, stress et hormones',
  intro: [
    "Que tu habites Longueuil, Saint-Lambert, La Prairie, Candiac ou Saint-Hubert, notre clinique de Brossard est au cœur de la Rive-Sud. Et si les déplacements ne cadrent pas avec ton horaire, tout l'accompagnement peut se faire en ligne.",
  ],
  sections: [
    {
      h2: "Un suivi qui s'adapte à ton horaire",
      paragraphes: [
        "Entre le travail, la famille et la circulation, trouver une heure pour soi n'est pas simple. Tu choisis donc la formule : évaluation à la clinique puis suivis en visioconférence, tout en clinique, ou tout en ligne. Dans tous les cas, les tests se font à la maison.",
      ],
    },
    {
      h2: 'Ce qu’on voit le plus souvent chez les femmes de 35 à 50 ans',
      puces: [
        "Le ventre qui prend du volume en périménopause, même sans changement d'alimentation. On l'explique dans [cet article sur le cortisol et la périménopause](/blog/perimenopause-ventre-cortisol-prise-de-poids).",
        'Une fatigue qui ne passe pas avec le sommeil',
        'Des envies de sucre en fin de journée, souvent liées à la glycémie',
        'Une digestion qui devient capricieuse dès que le stress monte',
      ],
    },
    {
      h2: "Comment se passe l'accompagnement",
      etapes: [
        {
          titre: 'Rencontre découverte (45 minutes, gratuite, en ligne)',
          texte: "On écoute ta situation et on vérifie si notre approche peut t'aider.",
        },
        {
          titre: 'Évaluation métabolique (60 à 75 minutes)',
          texte: 'En clinique ou en ligne, suivie de tests faits à la maison : stress, acidité gastrique et transit.',
        },
        {
          titre: 'Programme de 15 semaines',
          texte:
            'Plan personnalisé, suivis aux deux semaines et bilans aux semaines 6 et 13. [Voir le déroulement complet](/programme).',
        },
      ],
    },
  ],
  faq: [
    {
      q: 'Où est située la clinique ?',
      r: 'Au 7005, boulevard Taschereau, bureau 350, à Brossard (J4Z 1A7).',
    },
    {
      q: 'Dois-je venir en personne ?',
      r: "Non. L'évaluation, les suivis et les bilans peuvent tous se faire en visioconférence. Tu peux aussi combiner clinique et en ligne.",
    },
    {
      q: 'La naturopathie remplace-t-elle mon médecin ?',
      r: 'Non. La naturopathie ne pose pas de diagnostic et ne remplace pas un suivi médical. Elle agit sur l’alimentation, le mode de vie et la gestion du stress, en complément de tes autres soins.',
    },
    {
      q: 'Est-ce remboursé par les assurances ?',
      r: 'La plupart des assurances collectives et privées remboursent une partie des soins de naturopathie. Nous remettons des reçus admissibles.',
    },
  ],
  cta: {
    h2: 'Faire le point sans te déplacer',
    texte:
      'Pour savoir si notre approche te convient, commence par une rencontre découverte gratuite de 45 minutes, en ligne.',
  },
};

export const NATUROPATHE_MONTREAL: PageSeo = {
  path: '/naturopathe-montreal',
  title: 'Naturopathe pour Montréal : en ligne ou à Brossard',
  description:
    'Tu cherches une naturopathe à Montréal ? Suivi en ligne depuis chez toi ou à notre clinique de Brossard, de l’autre côté du pont Samuel-De Champlain.',
  surtitre: 'Montréal',
  h1: 'Tu habites Montréal ? Consulte une naturopathe en ligne ou à Brossard',
  intro: [
    "Notre clinique n'est pas sur l'île : elle est à Brossard, de l'autre côté du pont Samuel-De Champlain. Si tu habites Montréal, deux options s'offrent à toi : faire tout le suivi en ligne, ou venir à la clinique pour certaines rencontres.",
  ],
  sections: [
    {
      h2: 'Comment choisir une naturopathe',
      paragraphes: [
        "Au Québec, la naturopathie n'est pas encadrée par un ordre professionnel. Quelques repères aident à faire un choix éclairé :",
      ],
      puces: [
        "Membre d'une association professionnelle, comme l'ANPQ ou le RITMA, ce qui permet aussi d'obtenir des reçus d'assurance",
        "Une évaluation structurée au départ, avec des tests, plutôt qu'une liste de suppléments dès la première rencontre",
        'Un suivi régulier et un plan qui évolue selon ta réponse',
        'Une approche qui travaille avec ton médecin et ne te demande jamais de cesser un traitement prescrit',
      ],
    },
    {
      h2: "Ce qui distingue l'approche NEO",
      paragraphes: [
        "On se concentre sur le métabolisme des femmes de 35 à 50 ans. Le plan suit un ordre précis : on calme d'abord le stress et le cortisol, on rétablit la digestion, puis on travaille l'équilibre hormonal. [En savoir plus sur notre approche](/approche).",
        "Entre les rencontres, l'application NEO et LÉO, notre assistant, t'aident à appliquer ton plan au quotidien : recettes, liste d'épicerie, choix au restaurant.",
      ],
    },
    {
      h2: 'Venir à la clinique depuis Montréal',
      paragraphes: [
        "La clinique est au 7005, boulevard Taschereau, bureau 350, à Brossard. Elle est ouverte du lundi au jeudi de 8 h à 17 h et le vendredi de 8 h à 12 h. Si le trajet ne te convient pas, [le suivi en ligne](/naturopathe-en-ligne) offre le même accompagnement.",
      ],
    },
  ],
  faq: [
    {
      q: 'Avez-vous une clinique à Montréal ?',
      r: "Non, notre seule clinique est à Brossard, sur la Rive-Sud. Les personnes qui habitent Montréal sont suivies en ligne ou viennent à Brossard, selon leur préférence.",
    },
    {
      q: 'Le suivi en ligne est-il aussi complet qu’en clinique ?',
      r: "Oui. L'évaluation, les rencontres de suivi et les bilans se font en visioconférence, et les tests se font à la maison. Seul le lieu change.",
    },
    {
      q: "Combien de temps dure l'accompagnement ?",
      r: 'Le programme dure 15 semaines, avec une rencontre de suivi aux deux semaines et des bilans aux semaines 6 et 13.',
    },
  ],
  cta: {
    h2: 'Première étape : une rencontre en ligne',
    texte:
      'Que tu choisisses le suivi en ligne ou la clinique, tout commence par une rencontre découverte gratuite de 45 minutes, en visioconférence.',
  },
};

export const NATUROPATHE_EN_LIGNE: PageSeo = {
  path: '/naturopathe-en-ligne',
  title: 'Naturopathe en ligne partout au Québec | NEO Performance',
  description:
    "Consulte une naturopathe en ligne, partout au Québec : évaluation en visioconférence, tests à la maison, suivis aux deux semaines et reçus d'assurance.",
  surtitre: 'Téléconsultation',
  h1: 'Naturopathe en ligne, partout au Québec',
  intro: [
    "Tu habites Québec, Sherbrooke, Gatineau ou en région ? Toutes nos consultations sont offertes en visioconférence. Tu profites du même accompagnement qu'en clinique, depuis chez toi.",
  ],
  sections: [
    {
      h2: 'Comment se passe une consultation en ligne',
      etapes: [
        {
          titre: 'Rencontre découverte (45 minutes, gratuite)',
          texte: "Un appel vidéo pour comprendre ta situation et voir si on peut t'aider.",
        },
        {
          titre: 'Évaluation initiale (60 à 75 minutes)',
          texte:
            "Ta naturopathe fait le tour de ton historique en visioconférence. Tu fais ensuite les tests à la maison, selon ses consignes : stress, acidité gastrique et transit.",
        },
        {
          titre: 'Ton plan personnalisé',
          texte:
            "Structure alimentaire, gestion du stress, sommeil et suppléments au besoin, dans l'ordre qui convient à ton corps.",
        },
        {
          titre: 'Des suivis aux deux semaines',
          texte:
            'Des rencontres vidéo pour ajuster le plan, et des bilans métaboliques aux semaines 6 et 13 du [programme de 15 semaines](/programme).',
        },
      ],
    },
    {
      h2: 'Ce dont tu as besoin',
      puces: [
        'Un ordinateur, une tablette ou un téléphone avec caméra',
        'Une connexion Internet stable',
        'Un endroit calme pour la durée de la rencontre',
        "L'application NEO, où LÉO t'aide à appliquer ton plan entre les rencontres",
      ],
    },
    {
      h2: 'Les limites de la consultation en ligne',
      paragraphes: [
        "La naturopathie ne remplace pas un examen médical. Si tu as des symptômes nouveaux, intenses ou qui t'inquiètent, consulte d'abord un médecin. Ta naturopathe te le recommandera aussi si une situation sort de son champ de pratique.",
      ],
    },
    {
      h2: "Reçus d'assurance",
      paragraphes: [
        "Tu reçois des reçus d'assurance en naturopathie, que les rencontres aient lieu en ligne ou en clinique. La couverture dépend de ton contrat : vérifie-la auprès de ton assureur. Pour mieux connaître celles et ceux qui t'accompagnent, [découvre l'équipe](/equipe).",
      ],
    },
  ],
  faq: [
    {
      q: "Qu'est-ce qui change par rapport à la clinique ?",
      r: "Seulement le lieu. L'évaluation, les tests à la maison, les suivis et les bilans sont les mêmes.",
    },
    {
      q: 'Sur quelle plateforme se font les rencontres ?',
      r: 'La rencontre découverte se fait sur Google Meet. Tu reçois le lien avant le rendez-vous, sans rien installer.',
    },
    {
      q: 'Est-ce offert partout au Québec ?',
      r: 'Oui, les consultations en ligne sont offertes partout au Québec.',
    },
    {
      q: 'Faut-il installer une application ?',
      r: "Pas pour la rencontre découverte. Pendant le programme, tu as accès à l'application NEO et à LÉO pour suivre ton plan.",
    },
  ],
  cta: {
    h2: 'Ta première rencontre se fait déjà en ligne',
    texte: 'Un appel gratuit de 45 minutes pour faire le point sur ta situation, depuis chez toi.',
  },
};

export const PAGES_SEO = [
  PROGRAMME,
  NATUROPATHE_BROSSARD,
  NATUROPATHE_RIVE_SUD,
  NATUROPATHE_MONTREAL,
  NATUROPATHE_EN_LIGNE,
];
