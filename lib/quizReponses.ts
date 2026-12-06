// Traduction des réponses du quiz métabolique (components/Quiz.tsx) en texte lisible,
// pour NeoHub : [{ question, reponse }] dans l'ordre du quiz, au bon genre.
//
// Les libellés sont copiés mot pour mot de Quiz.tsx. Si une question ou un choix
// change dans Quiz.tsx, le changer ici aussi, et dans la copie de NeoHub
// (dépôt kpineo : src/lib/quiz/quizSite.js), qui traduit les anciens quiz.

export interface ReponsesBrutes {
  q1?: string; q2?: string;
  essais: string[]; resultat?: string;
  q3?: string; q4?: string; q5: string[];
  q6?: string; q7?: string; q9?: string; q8: string[];
  q11?: string; livres?: string; q10: string[];
}

export interface ReponseLisible { question: string; reponse: string }

// Libellé selon le genre : [féminin, masculin] ou un seul texte
type Libelle = string | [string, string];

interface Question {
  cle: keyof ReponsesBrutes;
  question: string;
  multiple?: boolean;
  choix: Record<string, Libelle>;
}

export const QUESTIONS_QUIZ: Question[] = [
  { cle: 'q1', question: 'Quel est ton sexe biologique ?', choix: { Femme: 'Féminin', Homme: 'Masculin' } },
  { cle: 'q2', question: 'Quel âge as-tu ?', choix: { '18-34': '18 - 34 ans', '35-44': '35 - 44 ans', '45-55': '45 - 55 ans', '56+': '56 ans et +' } },
  {
    cle: 'essais', multiple: true,
    question: "Qu'as-tu déjà essayé pour perdre du poids ou te sentir mieux ?",
    choix: {
      calories: 'Couper les calories / suivre une diète',
      cardio: "M'entraîner plus (cardio, gym)",
      jeune: 'Le jeûne intermittent',
      programme: 'Un programme minceur (points, keto, repas préparés…)',
      shakes: 'Des shakes ou suppléments minceur',
      medic: 'Une médication pour maigrir',
      rien: 'Rien encore, je commence',
    },
  },
  {
    cle: 'resultat', question: "Et qu'est-ce qui s'est passé ?",
    choix: {
      repris: "J'ai perdu, puis tout repris (ou plus)",
      plateau: "J'ai perdu un peu, puis plus rien ne bougeait",
      rien: "Rien n'a bougé malgré mes efforts",
    },
  },
  {
    cle: 'q3', question: "Comment décrirais-tu ton niveau d'énergie actuel ?",
    choix: {
      A: ['Je me sens fatiguée une bonne partie de la journée', 'Je me sens fatigué une bonne partie de la journée'],
      B: "Ça va, mais j'ai un crash en après-midi",
      C: "J'ai de l'énergie du matin au soir",
    },
  },
  {
    cle: 'q4', question: 'Comment dors-tu la nuit ?',
    choix: {
      A: 'Je me réveille souvent entre 2h et 4h',
      B: "J'ai du mal à m'endormir (cerveau actif)",
      C: ['Je dors beaucoup mais je me réveille fatiguée', 'Je dors beaucoup mais je me réveille fatigué'],
      D: "Je n'ai aucun problème de sommeil",
    },
  },
  {
    cle: 'q5', multiple: true, question: "À quoi t'identifies-tu le plus ?",
    choix: {
      A: ['Je me sens submergée, grosse charge mentale', 'Je me sens submergé, grosse charge mentale'],
      B: "J'ai des rages de sucre en après-midi et en soirée",
      C: ['Je suis fatiguée dès le réveil', 'Je suis fatigué dès le réveil'],
      D: "J'ai du mal à éteindre mon cerveau le soir",
      E: 'Je suis dans le « go go go » toute la journée',
      F: 'Aucune de ces réponses',
    },
  },
  {
    cle: 'q6', question: 'Où se loge principalement ta prise de poids ?',
    choix: { Ventre: 'Au niveau du ventre', Hanches: 'Hanches et cuisses', Diffuse: 'Partout de manière diffuse', Aucun: 'Aucune prise de poids' },
  },
  {
    cle: 'q7', question: 'À quelle fréquence as-tu des ballonnements ou un inconfort après les repas ?',
    choix: { Souvent: 'Presque après chaque repas', Parfois: 'Parfois, selon ce que je mange', Rarement: 'Rarement' },
  },
  {
    cle: 'q9', question: 'Vas-tu à la selle au moins une fois par jour, de manière régulière ?',
    choix: { Oui: "Oui, c'est régulier", Non: "Non, ce n'est pas régulier" },
  },
  {
    cle: 'q8', multiple: true, question: 'As-tu remarqué un de ces changements depuis 1 ou 2 ans ?',
    choix: {
      cycle: 'Mon cycle a changé (plus irrégulier, SPM plus fort)',
      chaleurs: 'Chaleurs ou sueurs nocturnes',
      libido: 'Baisse de libido ou de motivation',
      muscle: "Je perds du muscle malgré l'entraînement",
      cheveux: 'Cheveux plus fins, ongles cassants ou frilosité',
      aucun: 'Rien de tout ça',
    },
  },
  {
    cle: 'q11', question: 'Quel est ton objectif principal ?',
    choix: {
      'Perte de poids': 'Perdre du poids durablement',
      'Réduire le stress': 'Réduire mon stress et mon anxiété',
      'Améliorer mon énergie': 'Retrouver une énergie constante',
      'Améliorer ma digestion': 'Régler mes problèmes de digestion',
    },
  },
  {
    cle: 'livres', question: 'Combien de livres aimerais-tu perdre ?',
    choix: { 'moins de 10 lb': 'Moins de 10 lb', '10 à 20 lb': '10 à 20 lb', '20 à 40 lb': '20 à 40 lb', 'plus de 40 lb': 'Plus de 40 lb' },
  },
  {
    cle: 'q10', multiple: true, question: "Qu'est-ce qui pèse le plus sur ton quotidien ?",
    choix: {
      Image: "Mon image — je m'habille pour me cacher",
      Energie: ['Mon énergie — je suis constamment fatiguée', 'Mon énergie — je suis constamment fatigué'],
      Frustration: "La frustration — beaucoup d'efforts pour peu de résultats",
      Inconfort: "L'inconfort — les ballonnements dictent mes journées",
      Rien: 'Rien de tout ça',
    },
  },
];

// Plusieurs réponses à une même question : séparées par ce signe
export const SEPARATEUR_REPONSES = ' · ';

const texte = (l: Libelle, fem: boolean) => (Array.isArray(l) ? l[fem ? 0 : 1] : l);

export function reponsesLisibles(a: ReponsesBrutes): ReponseLisible[] {
  const fem = a.q1 !== 'Homme';
  const out: ReponseLisible[] = [];
  for (const q of QUESTIONS_QUIZ) {
    const brut = a[q.cle];
    const valeurs = (Array.isArray(brut) ? brut : brut ? [brut] : []).filter(Boolean) as string[];
    if (!valeurs.length) continue; // question non posée (ex. « livres » si l'objectif n'est pas le poids)
    // Choix multiples : dans l'ordre affiché dans le quiz, pas dans l'ordre des clics
    const ordre = Object.keys(q.choix);
    const tries = q.multiple ? [...valeurs].sort((x, y) => ordre.indexOf(x) - ordre.indexOf(y)) : valeurs;
    const reponse = tries.map(v => (q.choix[v] ? texte(q.choix[v], fem) : v)).join(SEPARATEUR_REPONSES);
    out.push({ question: q.question, reponse });
  }
  return out;
}
