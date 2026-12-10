/**
 * Pages piliers : un guide complet par grand sujet, rattaché aux articles du
 * blogue sur ce sujet. Chaque article appartient à UNE page pilier (lien
 * « vue d'ensemble » en bas de l'article) ; la page pilier liste tous ses articles.
 *
 * Contenu tiré du site et du blogue. Aucun chiffre ni aucune étude ajoutés.
 * Liens internes en [libellé](/chemin). Un seul appel à l'action (/consultation),
 * rendu par PageContenu en fin de page.
 */
import type { ContenuPage } from '../components/seo/PageContenu';

export interface PagePilier extends ContenuPage {
  slug: string;
  /** Libellé court (pied de page, lien depuis les articles). */
  label: string;
  title: string;
  description: string;
  /** id du membre de l'équipe (TEAM_MEMBERS) qui signe la page. */
  auteur: string;
  /** Slugs des articles du blogue rattachés à cette page. */
  articles: string[];
}

const CTA = {
  texte: 'Une rencontre découverte gratuite de 45 minutes, en ligne, avec une naturopathe de notre équipe.',
};

export const CORTISOL: PagePilier = {
  slug: 'cortisol-et-perte-de-poids',
  path: '/cortisol-et-perte-de-poids',
  label: 'Cortisol et perte de poids',
  title: "Cortisol et perte de poids : le guide d'un naturopathe",
  description:
    "Comment le cortisol freine la perte de poids et favorise le ventre : rythme, sommeil, fringales, mythes et habitudes utiles, expliqués par un naturopathe.",
  auteur: 'thibault',
  articles: [
    'cortisol-belly-mecanisme-graisse-abdominale',
    'cortisol-detox-4-mythes-rythme-circadien',
    'cortisol-viral-tiktok-mal-mesure',
    'canicule-cortisol-chaleur-menace-metabolisme',
    'mocktails-cortisol-ete-sans-alcool',
  ],
  surtitre: 'Guide',
  h1: "Cortisol et perte de poids : pourquoi le stress s'installe au ventre",
  intro: [
    "Oui, le cortisol peut freiner la perte de poids, surtout quand il reste élevé au mauvais moment de la journée. Le cortisol n'est pas un ennemi : c'est l'hormone qui t'aide à te réveiller le matin et à faire face aux imprévus. Le problème commence quand le stress devient chronique. Le rythme du cortisol se dérègle, la glycémie devient instable, le sommeil se fragilise et le corps a tendance à stocker davantage au niveau du ventre. Dans ce contexte, manger moins et t'entraîner plus ajoute souvent du stress au lieu d'en enlever.",
    "Cette page rassemble ce que nos naturopathes expliquent en consultation et dans [notre blogue](/blog) : comment le cortisol agit sur le poids, les signes qui peuvent orienter vers lui, les mythes à oublier et les habitudes qui aident vraiment.",
  ],
  sections: [
    {
      h2: 'Le cortisol, une hormone utile avant tout',
      paragraphes: [
        "Le cortisol suit une horloge de 24 heures. Il atteint son sommet dans l'heure qui suit le réveil, puis descend tranquillement au fil de la journée jusqu'à son point le plus bas, au milieu de la nuit. Ce rythme te donne de l'énergie le matin et permet un sommeil profond la nuit.",
        "Ce qui compte le plus, ce n'est pas la quantité totale de cortisol, mais la forme de cette courbe. Quand le stress s'accumule, elle peut s'aplatir : le cortisol est trop bas le matin, ce qui rend le réveil difficile, et trop haut le soir, ce qui nuit à l'endormissement. Nous l'expliquons en détail dans [notre article sur les mythes du « cortisol detox »](/blog/cortisol-detox-4-mythes-rythme-circadien).",
        "Ton cerveau règle la production de cortisol un peu comme un thermostat. Plusieurs signaux modifient ce réglage : la lumière, le sommeil, la glycémie, la digestion, l'inflammation et la charge mentale. Le corps ne fait pas vraiment la différence entre un stress physique, chimique ou psychologique : il additionne tout.",
      ],
    },
    {
      h2: 'Comment le cortisol favorise le stockage au ventre',
      paragraphes: [
        "Face à une menace, le cortisol demande au foie de libérer du sucre dans le sang pour te donner de l'énergie rapidement. L'insuline monte ensuite pour faire entrer ce sucre dans les cellules. Si cette énergie n'est pas utilisée, une partie est mise en réserve, souvent sous forme de graisse viscérale, celle qui se loge autour des organes.",
        "La région abdominale contient beaucoup de récepteurs au cortisol, ce qui explique en partie pourquoi le ventre est souvent la zone la plus tenace. La graisse viscérale est aussi plus inflammatoire, ce qui entretient une moins bonne réponse à l'insuline. Nous décrivons ce mécanisme dans [notre article sur le « cortisol belly »](/blog/cortisol-belly-mecanisme-graisse-abdominale).",
        "Le cortisol et l'insuline fonctionnent en partie en opposition. Quand le stress dure, l'insuline a plus de mal à faire son travail. C'est l'une des pistes que nous explorons quand une personne présente des signes de [résistance à l'insuline](/blog/la-resistance-a-linsuline-silencieuse-comment-la-reconnaitre-et-linverser-sans-regime).",
      ],
    },
    {
      h2: 'Le cercle du stress, du sommeil et des fringales',
      paragraphes: [
        "Un sommeil fragmenté fait monter la ghréline, l'hormone de la faim, et baisser la leptine, celle de la satiété. Résultat : plus de fringales, surtout pour le sucre, et une glycémie moins stable le lendemain. Le manque de sommeil rend aussi le système de stress plus réactif. Le cortisol du soir reste élevé, le sommeil se dégrade encore, et la boucle recommence.",
        "Ce cercle explique pourquoi tant de personnes ont l'impression de tout faire correctement sans voir de changement. Le problème n'est pas la discipline : le corps est simplement en mode protection.",
      ],
    },
    {
      h2: "Les stress cachés qui s'additionnent",
      paragraphes: [
        "Le stress ne vient pas seulement du travail ou des émotions. Plusieurs habitudes, souvent vues comme saines, envoient elles aussi un signal de stress au corps :",
      ],
      puces: [
        'La restriction calorique sévère et les repas sautés, qui provoquent des pics de cortisol.',
        "L'entraînement intense sans récupération suffisante, surtout après 40 ans.",
        'Les nuits courtes ou irrégulières.',
        "L'alcool, qui perturbe le sommeil et le rythme du cortisol. Nos [idées de mocktails sans alcool](/blog/mocktails-cortisol-ete-sans-alcool) offrent une façon simple de lever le pied.",
        "La chaleur et la déshydratation, qui sollicitent elles aussi le système de stress, comme l'explique [notre article sur la canicule et le cortisol](/blog/canicule-cortisol-chaleur-menace-metabolisme).",
        'Une digestion difficile, qui entretient une inflammation de fond.',
      ],
      apres: [
        "Chez la femme, la périménopause ajoute une couche : la baisse des œstrogènes retire une partie de l'effet tampon qu'ils exerçaient sur le système de stress. Nous en parlons sur notre page [périménopause et prise de poids](/perimenopause-et-prise-de-poids).",
      ],
    },
    {
      h2: 'Les signes qui peuvent orienter vers le cortisol',
      paragraphes: [
        "Aucun de ces signes ne permet de conclure quoi que ce soit à lui seul, mais leur combinaison mérite qu'on s'y attarde :",
      ],
      puces: [
        'Un ventre qui reste tenace malgré de bonnes habitudes.',
        "Des réveils difficiles le matin et un regain d'énergie le soir.",
        'Des réveils au milieu de la nuit.',
        'Des fringales de sucre en fin de journée.',
        "Une baisse d'énergie marquée en après-midi.",
        'Une digestion plus lente ou des ballonnements quand le stress monte.',
      ],
      apres: [
        "Si tes symptômes sont importants ou inhabituels, parles-en d'abord à ton médecin. Notre rôle n'est pas de poser un diagnostic, mais de comprendre comment ton mode de vie influence ton métabolisme.",
      ],
    },
    {
      h2: 'Ce que les mythes populaires oublient',
      paragraphes: ['Le cortisol est devenu un sujet viral sur les réseaux sociaux, avec son lot de raccourcis :'],
      puces: [
        "« Il faut faire une détox du cortisol. » Le cortisol n'est pas une toxine à éliminer. L'objectif est plutôt de lui redonner un rythme normal.",
        "« Un test à 8 h du matin suffit. » Une seule mesure ne montre pas l'évolution du cortisol au fil de la journée.",
        "« Le bon supplément règle tout. » Un supplément peut s'ajouter à de bonnes habitudes, mais il ne les remplace pas.",
        "« Le cocktail anti-cortisol fonctionne. » Rien ne montre qu'une boisson à la mode modifie le cortisol de façon importante.",
        "« Il suffit de manger moins et de bouger plus. » Pour un corps déjà stressé, c'est souvent le contraire qui se produit.",
      ],
      apres: [
        'Pour aller plus loin, lis [pourquoi le cortisol est si souvent mal mesuré](/blog/cortisol-viral-tiktok-mal-mesure).',
      ],
    },
    {
      h2: 'Les habitudes qui aident à calmer le système de stress',
      paragraphes: ["Il n'existe pas de solution unique, mais quelques bases reviennent dans presque tous nos plans :"],
      etapes: [
        {
          titre: 'La lumière du matin',
          texte:
            "Sors à la lumière naturelle 10 à 15 minutes dans l'heure qui suit ton réveil. En soirée, baisse l'éclairage et coupe les écrans dans la dernière heure avant le coucher.",
        },
        {
          titre: 'Un premier repas qui stabilise',
          texte:
            "Prends un vrai repas dans l'heure et demie qui suit ton réveil, avec une bonne source de protéines, et bois ton café après ce repas plutôt qu'à jeun.",
        },
        {
          titre: 'Des repas réguliers',
          texte:
            "Des protéines, des glucides complexes et de bons gras à chaque repas aident à garder une glycémie stable. L'objectif n'est pas de manger moins, mais de manger de façon plus régulière.",
        },
        {
          titre: 'Un sommeil régulier',
          texte:
            'Vise 7 à 9 heures de sommeil, avec des heures de coucher et de lever constantes, dans une chambre fraîche et sombre.',
        },
        {
          titre: 'Le bon mouvement',
          texte:
            "La marche, le yoga, la natation et une musculation bien dosée sollicitent moins le système de stress qu'un entraînement intense tous les jours. La [marche en intervalles](/blog/marche-en-intervalles-hormones-femme-40-ans) est un bon point de départ.",
        },
        {
          titre: 'Des pauses de respiration',
          texte:
            'Quelques minutes de respiration lente, plusieurs fois par jour, envoient au corps un signal de sécurité.',
        },
      ],
    },
    {
      h2: 'Comment on aborde le cortisol chez NEO Performance',
      paragraphes: [
        "Dans notre approche, le cortisol vient en premier. On travaille d'abord le stress et le cortisol, ensuite la digestion, puis l'équilibre hormonal, parce que ces trois piliers s'influencent les uns les autres.",
        "La première semaine, une rencontre d'évaluation de 60 à 75 minutes et des tests à faire à la maison, dont un questionnaire sur le stress, nous permettent de partir de tes données plutôt que de suppositions. Le plan s'ajuste ensuite au fil des suivis. Tout le déroulement est expliqué sur la page de notre [programme de 15 semaines](/programme).",
        "Nos naturopathes ne remplacent pas ton médecin. Si tu prends des médicaments ou si tu as un problème de santé, ton plan en tient compte.",
      ],
    },
  ],
  faq: [
    {
      q: 'Le cortisol peut-il vraiment faire prendre du poids ?',
      r: "Quand le stress est chronique, le cortisol favorise le stockage au niveau du ventre en agissant sur la glycémie, l'insuline, le sommeil et l'appétit. Il est rarement la seule cause, mais il fait souvent partie de l'équation.",
    },
    {
      q: 'Comment savoir si le cortisol est en cause ?',
      r: "Une seule prise de sang ne montre pas l'évolution du cortisol au fil de la journée. On regarde plutôt l'ensemble : sommeil, énergie, fringales, digestion et niveau de stress. En cas de symptômes importants, consulte ton médecin.",
    },
    {
      q: "Faut-il arrêter l'entraînement intense ?",
      r: "Pas forcément, mais il faut l'adapter. Si ton système de stress est déjà très sollicité, un entraînement intense tous les jours peut nuire à la récupération. La marche, une musculation bien dosée et le repos sont souvent plus utiles.",
    },
    {
      q: 'Les suppléments pour le cortisol sont-ils utiles ?',
      r: "Certains suppléments peuvent s'ajouter à un plan, mais aucun ne remplace le sommeil, des repas réguliers et la gestion du stress. Demande toujours conseil à une professionnelle avant d'en commencer un, surtout si tu prends des médicaments.",
    },
    {
      q: 'Combien de temps faut-il pour voir une différence ?',
      r: "Cela varie d'une personne à l'autre, et aucun délai ne peut être promis. Les premiers changements touchent souvent le sommeil et l'énergie, avant la silhouette.",
    },
  ],
  cta: { h2: 'Faisons le point sur ton stress et ton métabolisme', ...CTA },
};

export const PERIMENOPAUSE: PagePilier = {
  slug: 'perimenopause-et-prise-de-poids',
  path: '/perimenopause-et-prise-de-poids',
  label: 'Périménopause et prise de poids',
  title: 'Périménopause et prise de poids : comprendre et agir',
  description:
    "Pourquoi le ventre change en périménopause : hormones, cortisol, sommeil et muscle. Signes, mythes et ce qui aide, expliqués par une naturopathe.",
  auteur: 'tamara',
  articles: [
    'perimenopause-prise-de-poids-5-mythes',
    'perimenopause-ventre-cortisol-prise-de-poids',
    'perimenopause-40-ans-signes-meconnus',
    'perimenopause-pourquoi-consulter-naturopathe-avant-hormones',
    'marche-en-intervalles-hormones-femme-40-ans',
  ],
  surtitre: 'Guide',
  h1: 'Périménopause et prise de poids : ce qui change après 40 ans',
  intro: [
    "Pendant la périménopause, la prise de poids vient surtout de changements hormonaux, pas d'un manque de volonté. Les œstrogènes et la progestérone fluctuent, les cellules répondent moins bien à l'insuline, le système de stress devient plus réactif et le sommeil se fragilise. Le gras a alors tendance à migrer des hanches vers le ventre, parfois sans que la balance bouge beaucoup. Plusieurs leviers restent toutefois entre tes mains : l'alimentation, le mouvement, le sommeil et la gestion du stress.",
    'Cette page rassemble ce que nos naturopathes observent en consultation et ce que nous expliquons dans [notre blogue](/blog).',
  ],
  sections: [
    {
      h2: "Qu'est-ce que la périménopause ?",
      paragraphes: [
        "La périménopause est la période de transition qui précède la ménopause. Elle commence le plus souvent vers le milieu de la quarantaine, parfois dès le milieu de la trentaine, et peut s'étendre sur plusieurs années. Au début, les cycles peuvent rester réguliers, ce qui explique pourquoi beaucoup de femmes ne font pas le lien avec ce qu'elles ressentent.",
        "Contrairement à une idée répandue, les hormones ne baissent pas en ligne droite. Elles fluctuent, parfois d'un mois à l'autre, et ce sont surtout ces variations qui expliquent les symptômes.",
      ],
    },
    {
      h2: 'Les signes méconnus de la périménopause',
      paragraphes: [
        "Les bouffées de chaleur ne sont pas toujours les premiers signes. D'autres changements passent souvent inaperçus :",
      ],
      puces: [
        'Des cycles qui deviennent irréguliers.',
        'Un sommeil plus léger, avec des réveils vers 3 h du matin.',
        'Du brouillard mental et des oublis.',
        "De l'anxiété ou des sautes d'humeur inhabituelles.",
        'Une digestion qui change : ballonnements, nouvelles sensibilités alimentaires.',
        "Des fringales de sucre et une baisse d'énergie en après-midi.",
        "Une prise de poids au ventre sans changement d'habitudes.",
      ],
      apres: [
        "Nous les détaillons dans [notre article sur les signes méconnus de la périménopause](/blog/perimenopause-40-ans-signes-meconnus). Ces signes peuvent avoir d'autres causes : parles-en à ton médecin pour écarter tout autre problème de santé.",
      ],
    },
    {
      h2: 'Pourquoi le ventre change',
      paragraphes: [
        "Les œstrogènes aident les cellules à bien répondre à l'insuline. Quand ils baissent, le corps stocke plus facilement, surtout au niveau abdominal. Une partie du gras se redistribue donc vers le ventre, même quand le poids total change peu.",
        "La leptine, l'hormone qui signale la satiété, a aussi tendance à diminuer. L'appétit augmente, en particulier pour les aliments sucrés.",
        "Enfin, la masse musculaire diminue naturellement avec l'âge. Or le muscle dépense de l'énergie même au repos : moins de muscle, c'est un métabolisme qui ralentit, un sujet que nous développons sur notre page [métabolisme lent](/metabolisme-lent).",
      ],
    },
    {
      h2: 'Le rôle du cortisol',
      paragraphes: [
        "Les œstrogènes jouent un rôle de tampon sur le système de stress. Quand ils diminuent, les pics de cortisol deviennent plus hauts et durent plus longtemps, même si ton niveau de stress perçu n'a pas changé. Le cortisol du soir a aussi tendance à rester plus élevé, ce qui nuit au sommeil.",
        "La graisse du ventre est particulièrement sensible au cortisol, et elle en produit même une partie sur place, ce qu'une prise de sang ne montre pas toujours. Notre article [périménopause, ventre et cortisol](/blog/perimenopause-ventre-cortisol-prise-de-poids) explique ce lien en détail, et notre page [cortisol et perte de poids](/cortisol-et-perte-de-poids) en présente l'ensemble.",
      ],
    },
    {
      h2: 'Cinq mythes à oublier',
      puces: [
        "« Il n'y a rien à faire, c'est l'âge. » Les changements hormonaux sont réels, mais l'alimentation, le mouvement, le sommeil et le stress gardent beaucoup d'influence.",
        "« Il suffit de manger moins et de bouger plus. » Une restriction sévère et beaucoup de cardio intense font monter le cortisol et peuvent accélérer la perte de muscle.",
        "« Un supplément va rééquilibrer mes hormones. » Aucun produit ne remplace les bases.",
        "« Le gras du ventre, c'est seulement une question de calories. » Les hormones influencent aussi l'endroit où le corps fait ses réserves.",
        "« Le sommeil peut attendre. » Il est au contraire l'un des leviers les plus importants.",
      ],
      apres: [
        'Chaque mythe est expliqué dans [notre article sur les 5 mythes de la prise de poids en périménopause](/blog/perimenopause-prise-de-poids-5-mythes).',
      ],
    },
    {
      h2: 'Ce qui aide vraiment',
      etapes: [
        {
          titre: 'Des protéines à chaque repas',
          texte:
            "Une portion de protéines à chaque repas, avec des fibres et de bons gras, aide à stabiliser la glycémie et à préserver le muscle. Commencer le repas par les protéines et les légumes, avant les féculents, est une habitude simple.",
        },
        {
          titre: 'La musculation',
          texte:
            'Deux à trois séances de musculation par semaine aident à conserver la masse musculaire, qui joue un grand rôle dans le métabolisme.',
        },
        {
          titre: 'Un cardio plus doux',
          texte:
            "La marche rapide, la natation ou le yoga sollicitent moins le système de stress que l'entraînement intense répété. La [marche en intervalles](/blog/marche-en-intervalles-hormones-femme-40-ans), qui alterne trois minutes lentes et trois minutes soutenues, complète bien la musculation.",
        },
        {
          titre: 'Le sommeil',
          texte:
            "Des heures de coucher régulières, une chambre fraîche et sombre, moins d'écrans le soir, un souper léger terminé environ deux heures avant le coucher et moins d'alcool font une réelle différence.",
        },
        {
          titre: 'La gestion du stress',
          texte:
            'Quelques minutes de respiration lente, plusieurs fois par jour, et de vraies périodes de récupération aident à calmer le système de stress.',
        },
        {
          titre: 'La digestion',
          texte:
            "Des fibres variées, des légumes colorés et des aliments riches en polyphénols soutiennent le microbiome, qui change lui aussi avec les hormones. Notre page [digestion et perte de poids](/digestion-et-perte-de-poids) explique pourquoi.",
        },
      ],
      apres: [
        "Le jeûne demande de la nuance : une période de 12 à 14 heures entre le souper et le déjeuner peut convenir à certaines femmes, mais un jeûne prolongé n'est pas conseillé quand le système de stress est déjà très sollicité.",
      ],
    },
    {
      h2: 'Naturopathie et hormonothérapie',
      paragraphes: [
        "L'hormonothérapie est une option médicale qui convient à certaines femmes, et la décision se prend avec ton médecin. L'accompagnement en naturopathie ne s'y oppose pas et ne la remplace pas : il peut avoir lieu avant, ou en complément.",
        "Notre travail porte sur ce qui dépend de ton mode de vie : le stress, la digestion, l'alimentation, le sommeil et le mouvement. Nous expliquons cette complémentarité dans [notre article sur la consultation en naturopathie avant les hormones](/blog/perimenopause-pourquoi-consulter-naturopathe-avant-hormones).",
      ],
    },
    {
      h2: "L'accompagnement NEO pendant la périménopause",
      paragraphes: [
        "Une grande partie des femmes que nous accompagnons ont entre 35 et 50 ans. Notre approche suit un ordre précis : d'abord le stress et le cortisol, ensuite la digestion, puis l'équilibre hormonal. Après une rencontre d'évaluation et des tests à faire à la maison, ton plan s'ajuste au fil de suivis aux deux semaines.",
        'Tout le déroulement est expliqué sur la page de notre [programme de 15 semaines](/programme).',
      ],
    },
  ],
  faq: [
    {
      q: 'Est-ce normal de prendre du poids pendant la périménopause ?',
      r: "C'est fréquent. Les fluctuations hormonales, une moins bonne réponse à l'insuline, un sommeil plus léger et la perte de muscle favorisent le stockage au ventre. Ce n'est pas un manque de volonté.",
    },
    {
      q: 'À quel âge commence la périménopause ?',
      r: "Elle commence le plus souvent vers le milieu de la quarantaine, parfois dès le milieu de la trentaine, et peut s'étendre sur plusieurs années. Les cycles peuvent rester réguliers au début.",
    },
    {
      q: 'Faut-il manger moins pour perdre le ventre ?',
      r: 'Une restriction sévère fait souvent monter le cortisol et peut faire perdre du muscle. Des repas réguliers, riches en protéines et en fibres, sont généralement plus utiles.',
    },
    {
      q: 'Quel type d’activité physique privilégier ?',
      r: "La musculation deux à trois fois par semaine, complétée par la marche, la natation ou le yoga. L'entraînement très intense répété sollicite davantage le système de stress.",
    },
    {
      q: "Une naturopathe peut-elle remplacer l'hormonothérapie ?",
      r: "Non. L'hormonothérapie est une décision médicale à prendre avec ton médecin. La naturopathie agit sur le mode de vie et peut avoir lieu avant ou en complément.",
    },
  ],
  cta: { h2: 'Parlons de ce que tu vis en ce moment', ...CTA },
};

export const METABOLISME: PagePilier = {
  slug: 'metabolisme-lent',
  path: '/metabolisme-lent',
  label: 'Métabolisme lent',
  title: 'Métabolisme lent : comment relancer son métabolisme',
  description:
    "Métabolisme lent après 40 ans : ce qui le freine (stress, digestion, hormones, régimes) et comment le relancer sans régime, expliqué par un naturopathe.",
  auteur: 'hugues',
  articles: [
    'blocage-metabolique',
    'la-resistance-a-linsuline-silencieuse-comment-la-reconnaitre-et-linverser-sans-regime',
    'inflammaging-silencieuse',
    'peptides-hormones-femmes-2026-leviers-naturels',
  ],
  surtitre: 'Guide',
  h1: 'Métabolisme lent : comment relancer ton métabolisme sans régime',
  intro: [
    "Pour relancer un métabolisme lent, il faut d'abord comprendre ce qui le freine, plutôt que de manger encore moins. Un métabolisme qui ralentit est souvent une réponse de protection : le stress chronique, une digestion difficile, les changements hormonaux, le manque de sommeil et la perte de muscle poussent le corps à économiser son énergie. Les régimes stricts renforcent ce signal. Ce qui aide, c'est de retirer ces freins un par un : stabiliser la glycémie, préserver le muscle, mieux dormir et calmer le système de stress.",
    "Chez NEO Performance, on parle souvent de blocage métabolique. Cette page explique ce que cela veut dire, les signes à surveiller et les leviers qui reviennent dans nos plans.",
  ],
  sections: [
    {
      h2: "Qu'est-ce qu'un métabolisme lent ?",
      paragraphes: [
        "Ton métabolisme, c'est toute l'énergie que ton corps dépense chaque jour. Une grande partie sert simplement à te garder en vie : respirer, maintenir ta température, faire fonctionner tes organes. C'est ce qu'on appelle le métabolisme de base, le vrai moteur de ta dépense quotidienne.",
        "Quand on parle de métabolisme lent, on parle d'un corps qui dépense moins qu'avant ou qui fait plus facilement des réserves. Ce n'est pas un défaut de caractère. Le corps s'adapte à son environnement, et certaines situations le poussent à économiser.",
      ],
    },
    {
      h2: "Les trois freins qui s'enchaînent",
      paragraphes: ["Dans notre approche, trois blocages reviennent très souvent, et ils s'influencent comme des dominos :"],
      etapes: [
        {
          titre: 'Le cortisol',
          texte:
            "Quand le stress est chronique, le foie libère du sucre, l'insuline monte et le corps a tendance à stocker. Nous en parlons sur notre page [cortisol et perte de poids](/cortisol-et-perte-de-poids).",
        },
        {
          titre: 'La digestion',
          texte:
            "Une digestion difficile entretient l'inflammation, nuit à l'absorption des nutriments et s'accompagne souvent de ballonnements et de fatigue. Voir notre page [digestion et perte de poids](/digestion-et-perte-de-poids).",
        },
        {
          titre: 'Les hormones',
          texte:
            "Après 40 ans, la baisse des œstrogènes et de la progestérone favorise les fringales, la rétention d'eau et le stockage au ventre. C'est le sujet de notre page [périménopause et prise de poids](/perimenopause-et-prise-de-poids).",
        },
      ],
      apres: [
        "C'est pourquoi on les aborde dans cet ordre. Notre [guide du blocage métabolique](/blog/blocage-metabolique) présente cette logique en détail.",
      ],
    },
    {
      h2: "Le rôle de l'insuline",
      paragraphes: [
        "L'insuline fait entrer le sucre dans les cellules. Quand les cellules y répondent moins bien, le pancréas en produit davantage pour compenser. Une insuline élevée en permanence rend l'accès aux réserves de graisse plus difficile et favorise le stockage au niveau du ventre.",
        "Cette moins bonne réponse à l'insuline s'installe souvent sans bruit. Le stress chronique, le manque de sommeil, l'inflammation et la périménopause y contribuent. Son évaluation relève de ton médecin, mais certains signes peuvent t'inciter à lui en parler. Nous les décrivons dans [notre article sur la résistance à l'insuline](/blog/la-resistance-a-linsuline-silencieuse-comment-la-reconnaitre-et-linverser-sans-regime).",
      ],
    },
    {
      h2: "Les signes d'un métabolisme qui ralentit",
      puces: [
        'Une balance qui ne bouge plus malgré tes efforts.',
        'Un ventre difficile à aplatir.',
        'De la fatigue dans l’heure qui suit les repas.',
        'Des fringales de sucre quelques heures après avoir mangé, ou en soirée.',
        'Un brouillard mental en après-midi.',
        'Des ballonnements et une digestion lente.',
        "Une récupération plus lente après l'effort.",
      ],
      apres: [
        "Ces signes ne posent pas de diagnostic. Ils peuvent avoir plusieurs causes, dont certaines relèvent du médecin, comme un problème de thyroïde. En cas de doute, commence par une consultation médicale.",
      ],
    },
    {
      h2: 'Pourquoi les régimes ralentissent le métabolisme',
      paragraphes: [
        "Couper fortement les portions est perçu par le corps comme une agression. Il réagit en produisant plus de cortisol et en réduisant ses dépenses. La perte de poids rapide des débuts vient alors souvent de l'eau et du muscle, et le poids revient dès que l'on relâche.",
        "Perdre du muscle est un vrai problème : le muscle dépense de l'énergie même au repos et aide le corps à bien gérer le sucre. Une perte de poids qui ne protège pas le muscle fragilise donc le métabolisme à long terme. Nous abordons aussi cette question dans [notre article sur le GLP-1](/blog/ozempic-naturel-stimuler-glp-1-sans-injection).",
      ],
    },
    {
      h2: "L'inflammation silencieuse",
      paragraphes: [
        "Avec l'âge, une inflammation de faible intensité peut s'installer sans symptôme évident. On l'appelle parfois inflammaging. Le stress chronique, une digestion fragilisée, un microbiome moins diversifié et la baisse des œstrogènes l'alimentent. Cette inflammation de fond est associée au gras abdominal, à la perte de muscle et à une moins bonne réponse à l'insuline.",
        "Elle se manifeste parfois par une fatigue persistante, des douleurs diffuses ou une récupération lente, des signes qui peuvent aussi avoir d'autres causes. Pour en savoir plus, lis [notre article sur l'inflammation silencieuse après 40 ans](/blog/inflammaging-silencieuse) et [notre article sur les leviers naturels des hormones féminines](/blog/peptides-hormones-femmes-2026-leviers-naturels).",
      ],
    },
    {
      h2: 'Comment relancer ton métabolisme',
      etapes: [
        {
          titre: "Les protéines et les fibres d'abord",
          texte:
            'Commence tes repas par les protéines et les légumes, puis termine par les féculents. Une portion de protéines à chaque repas aide à préserver le muscle et à stabiliser la glycémie.',
        },
        {
          titre: 'Des fibres variées',
          texte:
            "L'avoine, les légumineuses, les poireaux et des légumes variés nourrissent les bonnes bactéries de l'intestin, qui participent à la satiété.",
        },
        {
          titre: 'La musculation',
          texte:
            "Deux à trois séances par semaine, avec assez de protéines, sont l'un des meilleurs moyens de protéger ton métabolisme. La marche complète bien ces séances.",
        },
        {
          titre: 'Le sommeil',
          texte: 'Vise 7 à 8 heures régulières. Le sommeil fait partie des premiers leviers que nous travaillons.',
        },
        {
          titre: 'Le stress',
          texte:
            'La lumière naturelle le matin, la marche et de vrais moments de décompression aident à calmer le système de stress.',
        },
        {
          titre: 'Une alimentation de type méditerranéen',
          texte:
            "Des aliments peu transformés, de bons gras et beaucoup de légumes, avec moins de sucres raffinés, de fritures et d'alcool.",
        },
      ],
      apres: [
        "Les suppléments peuvent compléter un plan, mais ils ne remplacent pas ces bases. Demande conseil avant d'en prendre, surtout si tu prends des médicaments.",
      ],
    },
    {
      h2: "L'approche NEO pour un métabolisme qui ralentit",
      paragraphes: [
        "Notre [programme de 15 semaines](/programme) commence par une évaluation de 60 à 75 minutes et des tests à faire à la maison sur le stress, l'acidité gastrique et le transit. Suit un reset métabolique de 14 jours pour calmer l'inflammation et stabiliser la glycémie, sans diète restrictive ni calcul de calories. Des suivis aux deux semaines et des bilans aux semaines 6 et 13 permettent d'ajuster le plan.",
        "Aucun résultat précis n'est promis, car chaque corps réagit à son rythme. L'objectif est que tu comprennes ce qui freine ton métabolisme et que tu gardes de bonnes habitudes à long terme.",
      ],
    },
  ],
  faq: [
    {
      q: 'Peut-on vraiment relancer un métabolisme lent ?',
      r: "On peut agir sur plusieurs facteurs qui le freinent : le stress, le sommeil, la digestion, la glycémie et la masse musculaire. La façon dont le corps réagit varie d'une personne à l'autre.",
    },
    {
      q: 'Pourquoi je ne perds plus de poids en mangeant moins ?',
      r: 'Une restriction prolongée est perçue comme un stress. Le corps produit plus de cortisol, réduit ses dépenses et peut perdre du muscle, ce qui rend la perte de poids plus difficile.',
    },
    {
      q: 'Est-ce que ma thyroïde peut être en cause ?',
      r: "C'est possible, et seul un médecin peut le vérifier. Si tu as des doutes, demande-lui une évaluation. Notre accompagnement ne remplace pas un suivi médical.",
    },
    {
      q: 'La musculation aide-t-elle vraiment le métabolisme ?',
      r: "Le muscle dépense de l'énergie même au repos et aide à gérer le sucre. Deux à trois séances par semaine, avec assez de protéines, sont un bon point de départ.",
    },
    {
      q: 'Faut-il compter les calories ?',
      r: "Ce n'est pas notre approche. Nous misons sur des repas réguliers et rassasiants, riches en protéines et en fibres, ainsi que sur le sommeil et la gestion du stress.",
    },
  ],
  cta: { h2: "Comprends ce qui freine ton métabolisme", ...CTA },
};

export const DIGESTION: PagePilier = {
  slug: 'digestion-et-perte-de-poids',
  path: '/digestion-et-perte-de-poids',
  label: 'Digestion et perte de poids',
  title: 'Digestion et perte de poids : ballonnements et intestin',
  description:
    "Comment la digestion influence le poids : microbiome, GLP-1, stress et ballonnements. Eau, gaz ou graisse, et ce qui aide, selon un naturothérapeute.",
  auteur: 'brice',
  articles: [
    'ton-microbiome-poids-science',
    'ozempic-naturel-stimuler-glp-1-sans-injection',
    'gonflement-ete-retention-eau-pas-graisse',
  ],
  surtitre: 'Guide',
  h1: 'Digestion et perte de poids : le rôle de ton intestin et des ballonnements',
  intro: [
    "Une digestion difficile peut freiner la perte de poids. Ton intestin participe à la satiété, à la gestion du sucre et au niveau d'inflammation dans le corps. Quand le microbiome est moins diversifié, que le transit ralentit ou que le stress perturbe la digestion, les fringales augmentent et le corps a plus de mal à trouver son équilibre. Les ballonnements, eux, ne sont pas de la graisse : ce sont des signaux qui méritent d'être écoutés. Soutenir la digestion fait donc souvent partie du plan, au même titre que l'alimentation et le sommeil.",
    'Cette page rassemble ce que nos naturopathes expliquent en consultation et dans [notre blogue](/blog).',
  ],
  sections: [
    {
      h2: 'Ton intestin, un acteur du poids',
      paragraphes: [
        "Ton intestin abrite un très grand nombre de bactéries qui forment ton microbiome. Ces bactéries fermentent les fibres que tu manges et produisent des acides gras à chaîne courte, comme le butyrate. Ces petites molécules participent à la régulation de l'appétit, de la glycémie et de la mise en réserve des graisses.",
        "Un microbiome diversifié est associé à un meilleur équilibre métabolique. Quand la variété des bactéries diminue, ces signaux deviennent moins efficaces. Nous expliquons ce que dit la recherche dans [notre article sur le microbiome et le poids](/blog/ton-microbiome-poids-science).",
        "Le microbiome joue aussi un rôle dans l'équilibre des œstrogènes. C'est l'une des raisons pour lesquelles la digestion change souvent pendant la [périménopause](/perimenopause-et-prise-de-poids).",
      ],
    },
    {
      h2: 'La satiété et le GLP-1',
      paragraphes: [
        "Le GLP-1 est une hormone produite par l'intestin après chaque repas. Il envoie au cerveau un signal de satiété, ralentit la vidange de l'estomac et aide l'insuline à faire son travail. C'est cette hormone que certains médicaments imitent.",
        "Ta propre production de GLP-1 dépend en partie de ton alimentation et de ton niveau de stress. Les fibres fermentescibles nourrissent les bactéries qui stimulent sa sécrétion, et commencer le repas par les protéines et les légumes favorise aussi cette réponse. À l'inverse, un stress chronique la réduit, ce qui peut se traduire par plus de fringales. Notre [article sur le GLP-1](/blog/ozempic-naturel-stimuler-glp-1-sans-injection) détaille ces mécanismes. Si tu prends un médicament, n'y change rien sans en parler à ton médecin.",
      ],
    },
    {
      h2: 'Quand le stress dérègle la digestion',
      paragraphes: [
        "Sous l'effet du stress, le corps détourne ses ressources vers la réponse d'urgence. Les mouvements de l'intestin ralentissent et l'acidité de l'estomac peut diminuer. Résultat : digestion lente, ballonnements et nutriments moins bien absorbés.",
        "C'est pour cette raison que, dans notre approche, la digestion vient juste après le stress et le cortisol. Notre page [cortisol et perte de poids](/cortisol-et-perte-de-poids) explique ce lien.",
      ],
    },
    {
      h2: "La paroi intestinale et l'inflammation",
      paragraphes: [
        "La paroi de l'intestin sert de barrière. Quand elle est fragilisée, des fragments de bactéries peuvent passer dans la circulation et entretenir une inflammation de faible intensité. Cette inflammation de fond est associée à une moins bonne réponse à l'insuline et à un métabolisme qui fonctionne moins bien.",
        "Plusieurs facteurs fragilisent cet équilibre : une alimentation pauvre en fibres, le sucre raffiné, l'alcool, le stress chronique, les antibiotiques et les changements hormonaux de la quarantaine. Notre page [métabolisme lent](/metabolisme-lent) revient sur le rôle de l'inflammation.",
      ],
    },
    {
      h2: "Ballonnements, rétention d'eau ou graisse ?",
      paragraphes: ["Un ventre plus gonflé ne veut pas dire que tu as pris de la graisse. Il est utile de distinguer trois situations :"],
      puces: [
        'Les ballonnements digestifs varient au fil de la journée. Ils sont souvent liés aux repas, au stress ou à une digestion lente.',
        "La rétention d'eau apparaît en quelques heures ou quelques jours. Le tissu est plus souple, souvent aux chevilles, aux mains ou au bas du ventre, et il change d'un jour à l'autre.",
        "La graisse s'installe sur plusieurs semaines, de façon plus uniforme, et ne varie pas du matin au soir.",
      ],
      apres: [
        "La chaleur, par exemple, favorise la rétention d'eau, comme l'explique [notre article sur le gonflement en été](/blog/gonflement-ete-retention-eau-pas-graisse). Un gonflement soudain, douloureux ou d'un seul côté, ou accompagné d'essoufflement, demande de consulter un médecin rapidement.",
      ],
    },
    {
      h2: 'Les signes digestifs à ne pas ignorer',
      paragraphes: ['Ces signaux ne posent pas de diagnostic, mais ils méritent d’être explorés :'],
      puces: [
        'Des ballonnements fréquents.',
        'Une digestion lente ou un transit irrégulier.',
        "De l'inconfort après les repas.",
        'Des fringales de sucre en fin de journée.',
        'De la fatigue après les repas.',
        'Une prise de poids au ventre sans changement dans ton alimentation.',
      ],
      apres: ["Si tes symptômes sont importants, persistants ou douloureux, consulte d'abord ton médecin."],
    },
    {
      h2: 'Les mythes sur la digestion et le poids',
      puces: [
        "« Les probiotiques font maigrir. » Ils peuvent soutenir le microbiome, mais ils ne font pas maigrir à eux seuls.",
        "« Il suffit de boire plus d'eau pour dégonfler. » L'eau plate, sans minéraux, ne règle pas à elle seule la rétention d'eau.",
        "« Il faut faire une cure détox. » Le foie et l'intestin font déjà ce travail chaque jour. Ils ont surtout besoin de bonnes bases.",
        "« Manger moins va régler les ballonnements. » Une restriction prolongée réduit la variété des fibres, et donc la diversité du microbiome.",
        "« Un test de microbiome me dira quoi manger. » Les tests vendus au grand public ont leurs limites et donnent souvent des recommandations générales.",
      ],
    },
    {
      h2: 'Ce qui aide la digestion au quotidien',
      etapes: [
        {
          titre: 'Varier les fibres',
          texte:
            "Plus que la quantité, c'est la variété qui compte : légumineuses, légumes racines, fruits entiers, avoine, graines de chia, poireaux.",
        },
        {
          titre: 'Ajouter des aliments fermentés',
          texte: 'Le yogourt, le kéfir, la choucroute, le kimchi ou le miso apportent de la diversité au microbiome.',
        },
        {
          titre: 'Prendre le temps de manger',
          texte: 'Mastiquer lentement et manger dans le calme aident la digestion à bien démarrer.',
        },
        {
          titre: "Ordonner l'assiette",
          texte:
            'Commencer par les protéines et les légumes, puis finir par les féculents, favorise la satiété et une glycémie plus stable.',
        },
        {
          titre: 'Réduire ce qui irrite',
          texte: "Moins de sucre raffiné, d'alcool, d'édulcorants artificiels et d'aliments ultra-transformés.",
        },
        {
          titre: 'Bouger et bien dormir',
          texte:
            'Une courte marche en fin de journée, 7 à 8 heures de sommeil et la lumière naturelle du matin soutiennent aussi la digestion.',
        },
      ],
    },
    {
      h2: 'Comment on évalue la digestion chez NEO',
      paragraphes: [
        "Dès la première semaine de notre [programme de 15 semaines](/programme), tu fais à la maison des tests simples sur l'acidité gastrique et le transit, en plus d'un questionnaire sur le stress. Ces tests ne posent pas de diagnostic : ils donnent des indices qui nous aident à partir de tes données plutôt que de suppositions.",
        "Le plan suit ensuite un ordre précis : d'abord le stress et le cortisol, ensuite la digestion, puis l'équilibre hormonal. Si des suppléments sont envisagés, ils viennent après les bases, et ta naturopathe t'aide à choisir ce qui convient à ta situation.",
      ],
    },
  ],
  faq: [
    {
      q: 'Une mauvaise digestion peut-elle empêcher de perdre du poids ?',
      r: "Elle peut y contribuer. Le microbiome participe à la satiété et à la gestion du sucre, et une digestion difficile entretient souvent l'inflammation et les fringales. C'est rarement le seul facteur.",
    },
    {
      q: 'Les ballonnements font-ils grossir ?',
      r: "Non. Les ballonnements et la rétention d'eau ne sont pas de la graisse. Ils peuvent toutefois signaler une digestion à soutenir.",
    },
    {
      q: 'Les probiotiques aident-ils à maigrir ?',
      r: "Ils ne font pas maigrir à eux seuls. Une alimentation variée, riche en fibres et en aliments fermentés, reste la base. Demande conseil avant de choisir un probiotique.",
    },
    {
      q: 'Combien de temps faut-il pour améliorer sa digestion ?',
      r: "Cela dépend de chaque personne, et aucun délai ne peut être promis. Le microbiome change progressivement avec l'alimentation et les habitudes.",
    },
    {
      q: 'Quand faut-il consulter un médecin ?',
      r: "Si tes symptômes sont importants, persistants ou douloureux, ou si un gonflement est soudain ou d'un seul côté. Notre accompagnement ne remplace pas un suivi médical.",
    },
  ],
  cta: { h2: 'Faisons le point sur ta digestion', ...CTA },
};

export const PAGES_PILIERS: PagePilier[] = [CORTISOL, PERIMENOPAUSE, METABOLISME, DIGESTION];

/** Page pilier d'un article du blogue (lien « vue d'ensemble »). */
export function pilierDeLArticle(slugArticle: string): PagePilier | undefined {
  return PAGES_PILIERS.find((p) => p.articles.includes(slugArticle));
}
