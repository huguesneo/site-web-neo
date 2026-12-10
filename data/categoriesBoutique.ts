/**
 * Pages de catégorie de la boutique (/boutique/categorie/[slug]).
 * Une entrée par catégorie WooCommerce qui contient des produits publics.
 * Non retenues : « Suppléments » (catégorie parente = toute la boutique),
 * « NEOflow » (réservée aux clients) et « thyroide » (un seul produit).
 */

export interface CategorieBoutique {
  /** Segment d'URL : /boutique/categorie/<slug> */
  slug: string;
  /** Slug de la catégorie WooCommerce correspondante. */
  wcSlug: string;
  /** Nom court (fil d'Ariane, liens). */
  label: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
}

export const CATEGORIES_BOUTIQUE: CategorieBoutique[] = [
  {
    slug: 'cortisol',
    wcSlug: 'cortisol',
    label: 'Stress et cortisol',
    title: 'Suppléments cortisol et stress | Boutique NEO Performance',
    description:
      'Magnésium, L-théanine, 5-HTP et formules adaptogènes : les suppléments liés au stress et au cortisol choisis par nos naturopathes de Brossard.',
    h1: 'Suppléments pour le stress et le cortisol',
    intro:
      "Le stress chronique fait partie des premiers sujets abordés en consultation, parce qu'il touche le sommeil, l'énergie et le rapport à la nourriture. Cette sélection regroupe les suppléments que nos naturopathes utilisent le plus souvent quand le cortisol est au cœur du bilan : magnésium, acides aminés comme la L-théanine ou le 5-HTP, plantes adaptogènes et formules complètes. Chaque produit vient de laboratoires reconnus, Designs for Health et Evo Lab, et a été choisi pour la qualité de ses ingrédients. Un supplément s'ajoute à de bonnes habitudes de sommeil, d'alimentation et de mouvement, il ne les remplace pas. Pour savoir lequel convient à ta situation, parles-en à ta naturopathe.",
  },
  {
    slug: 'digestion',
    wcSlug: 'digestion',
    label: 'Digestion',
    title: 'Suppléments digestion et flore intestinale | Boutique NEO',
    description:
      'Probiotiques Metagenics, enzymes digestives, fibres et L-glutamine : les suppléments pour la digestion sélectionnés par nos naturopathes.',
    h1: 'Suppléments pour la digestion et la flore intestinale',
    intro:
      "Ballonnements, transit irrégulier, inconfort après les repas : la digestion revient souvent quand on parle de métabolisme et de poids. Cette catégorie réunit les produits que nos naturopathes proposent pour accompagner la santé intestinale : probiotiques Metagenics UltraFlora, enzymes digestives, fibres prébiotiques, L-glutamine et formules à base de plantes de Designs for Health et ATP Lab. Certains se prennent sur de longues périodes, d'autres sur quelques semaines seulement, selon ton bilan. Comme le microbiome de chaque personne est différent, le bon choix dépend de ce que tu ressens et de tes habitudes. En cas de doute, demande conseil à ta naturopathe avant de commencer un nouveau produit.",
  },
  {
    slug: 'detox',
    wcSlug: 'detox',
    label: 'Détox',
    title: 'Suppléments détox et antioxydants | Boutique NEO Performance',
    description:
      'Antioxydants, acides aminés, chlorella et fibres prébiotiques : une petite sélection détox choisie par nos naturopathes, sans promesse de cure.',
    h1: 'Suppléments détox et antioxydants',
    intro:
      "Le mot détox est partout, et il promet souvent plus qu'il ne livre. Chez NEO Performance, on rappelle que le foie et l'intestin font ce travail chaque jour, et qu'ils ont surtout besoin d'une bonne alimentation, de sommeil et de mouvement. Cette petite sélection regroupe des sources d'antioxydants et d'acides aminés, de la chlorella, des fibres prébiotiques et un probiotique, de Designs for Health, Metagenics et ATP Lab. Aucun de ces produits ne remplace ces bases : ils s'intègrent à une démarche globale suivie par une naturopathe. Si tu envisages une période de nettoyage, commence par en discuter en consultation pour choisir ce qui a du sens pour toi.",
  },
  {
    slug: 'hormones-metabolisme',
    wcSlug: 'endocrinien-metabolisme',
    label: 'Hormones et métabolisme',
    title: 'Suppléments hormones et métabolisme | Boutique NEO',
    description:
      'Équilibre féminin, coenzyme Q10, NAC, sommeil et système nerveux : les suppléments liés aux hormones et au métabolisme choisis par nos naturopathes.',
    h1: 'Suppléments pour les hormones et le métabolisme',
    intro:
      "Après 40 ans, les changements hormonaux et la façon dont le corps utilise l'énergie deviennent des sujets centraux pour beaucoup de femmes que nous accompagnons. Cette catégorie rassemble des formules liées au système endocrinien et au métabolisme : nutriments pour l'équilibre féminin, coenzyme Q10, N-acétylcystéine, formules pour le sommeil et le système nerveux, ainsi que des mélanges de plantes de Designs for Health et Evo Lab. Ces produits ne remplacent pas un suivi médical ni une hormonothérapie prescrite. Ils s'utilisent dans un plan global, après un bilan qui tient compte de ton cycle, de ton sommeil et de ton niveau de stress. Ta naturopathe peut t'aider à faire le tri.",
  },
  {
    slug: 'glycemie',
    wcSlug: 'glycemie',
    label: 'Glycémie',
    title: 'Suppléments glycémie et sucre sanguin | Boutique NEO',
    description:
      'Chrome, berbérine, EGCG et probiotique : les suppléments liés à la glycémie choisis par nos naturopathes, en complément de ton alimentation.',
    h1: 'Suppléments pour la glycémie',
    intro:
      "La glycémie, c'est-à-dire le taux de sucre dans le sang, influence l'énergie, la faim et le stockage des graisses tout au long de la journée. Nos naturopathes en parlent souvent avec les personnes qui ont des fringales ou des coups de fatigue après les repas. Cette sélection regroupe des suppléments liés à cette question : chrome, berbérine, extrait de thé vert (EGCG), un probiotique Metagenics et des formules d'Evo Lab et de Designs for Health. Ils ne remplacent ni un traitement du diabète ni l'avis de ton médecin. La base reste l'assiette, le mouvement et le sommeil. Un supplément vient ensuite, si ton bilan le justifie.",
  },
  {
    slug: 'proteines',
    wcSlug: 'proteine',
    label: 'Protéines',
    title: 'Protéines en poudre et créatine | Boutique NEO Performance',
    description:
      "Protéines ATP Lab (isolat, bœuf, végétalienne), créatine et électrolytes : de quoi atteindre ton apport en protéines, choisi par nos naturopathes.",
    h1: 'Protéines en poudre, créatine et récupération',
    intro:
      "Les protéines sont souvent le premier ajustement qu'on fait dans l'assiette, surtout après 40 ans, quand la masse musculaire devient plus difficile à conserver. Cette catégorie réunit des protéines en poudre d'ATP Lab (isolat de lactosérum, protéine de bœuf, mélange végétalien biologique), de la créatine monohydrate de Designs for Health, des électrolytes SIIP et quelques produits complémentaires. Une poudre ne remplace pas les repas : elle aide simplement à atteindre ton apport quotidien quand le temps ou l'appétit manquent. Ta naturopathe peut t'aider à estimer la quantité de protéines qui te convient selon ton poids, ton activité et tes objectifs.",
  },
  {
    slug: 'sante-generale',
    wcSlug: 'sante-generale',
    label: 'Santé générale',
    title: 'Suppléments santé générale et vitamines | Boutique NEO',
    description:
      'Multivitamines, magnésium, vitamine D3, oméga-3, zinc et collagène : les suppléments de base recommandés par nos naturopathes de Brossard.',
    h1: 'Suppléments de santé générale et vitamines',
    intro:
      "Cette catégorie regroupe la majorité de la boutique : les suppléments de base que nos naturopathes recommandent le plus souvent pour compléter l'alimentation. On y trouve des multivitamines, du magnésium sous plusieurs formes, de la vitamine D3, des oméga-3, du zinc, du fer, du collagène et des probiotiques, choisis chez Designs for Health, Evo Lab, Metagenics et ATP Lab pour la qualité et la pureté de leurs ingrédients. Ces produits ne sont pas des médicaments et ne visent pas à traiter une maladie. Les besoins varient beaucoup d'une personne à l'autre. Avant d'en combiner plusieurs, prends le temps d'en parler avec ta naturopathe.",
  },
];

// Ordre de priorité pour choisir LA catégorie d'un produit dans le fil d'Ariane
// (un produit appartient souvent à plusieurs catégories WooCommerce).
const PRIORITE = ['cortisol', 'digestion', 'glycemie', 'proteine', 'detox', 'endocrinien-metabolisme', 'sante-generale'];

export function categorieParWcSlug(wcSlug: string): CategorieBoutique | undefined {
  return CATEGORIES_BOUTIQUE.find((c) => c.wcSlug === wcSlug);
}

/** Catégorie principale d'un produit, d'après ses catégories WooCommerce. */
export function categoriePrincipale(wcSlugs: string[] = []): CategorieBoutique | undefined {
  const s = PRIORITE.find((w) => wcSlugs.includes(w));
  return s ? categorieParWcSlug(s) : undefined;
}
