import { POSTES, type Poste } from '@/data/postes';

/*
  Règles de la section Carrières, communes au navigateur (formulaire) et au
  serveur (app/api/carrieres). Le serveur revalide tout : la validation du
  navigateur n'est là que pour le confort du candidat.
*/

/* ─────────────────────────────── Postes ─────────────────────────────── */

const FUSEAU = 'America/Toronto';

/** Date du jour à Montréal, au format AAAA-MM-JJ. */
function aujourdhui(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSEAU,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Un poste est ouvert s'il est actif et que sa date limite (incluse) n'est pas passée. */
export function estOuvert(poste: Poste): boolean {
  if (!poste.actif) return false;
  if (poste.dateLimite && aujourdhui() > poste.dateLimite) return false;
  return true;
}

export function postesOuverts(): Poste[] {
  return POSTES.filter(estOuvert);
}

export function trouverPosteOuvert(slug: string): Poste | undefined {
  const poste = POSTES.find((p) => p.slug === slug);
  return poste && estOuvert(poste) ? poste : undefined;
}

/** « 2027-01-31 » → « 31 janvier 2027 ». */
export function formaterDateLimite(date: string): string {
  const [a, m, j] = date.split('-').map(Number);
  if (!a || !m || !j) return date;
  return new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(a, m - 1, j)));
}

/* ───────────────────────────── Formulaire ───────────────────────────── */

export const TEXTE_CONSENTEMENT =
  'J\'accepte que NEO Performance utilise mes renseignements uniquement pour évaluer ma candidature. Ils seront supprimés au plus tard 12 mois après sa réception.';

export const MAX_SITUATION = 1000;
export const MAX_NOM = 80;
export const MAX_COURRIEL = 200;
export const MAX_TELEPHONE = 30;
export const MAX_LIEN_VIDEO = 500;

/** 4 Mo : Netlify plafonne le corps d'une requête de fonction à environ 6 Mo. */
export const MAX_CV_OCTETS = 4 * 1024 * 1024;

export const EXTENSIONS_CV = ['pdf', 'doc', 'docx'] as const;
export type ExtensionCv = (typeof EXTENSIONS_CV)[number];

export const ACCEPT_CV =
  '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/**
 * Types MIME admis. Certains navigateurs n'en envoient aucun, ou un type
 * générique : l'extension fait alors foi, et le serveur vérifie de toute façon
 * la signature réelle du fichier.
 */
const TYPES_CV: Record<ExtensionCv, string[]> = {
  pdf: ['application/pdf'],
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
};

/** Nom du champ piège : invisible pour les humains, rempli par les robots. */
export const CHAMP_PIEGE = 'site_web';

export function extensionCv(nomFichier: string): ExtensionCv | null {
  const ext = nomFichier.toLowerCase().split('.').pop() ?? '';
  return (EXTENSIONS_CV as readonly string[]).includes(ext) ? (ext as ExtensionCv) : null;
}

/** Ne garde que les chiffres ; accepte 10 chiffres, ou 11 commençant par 1. */
/**
 * Lien de vidéo de présentation (facultatif) : une adresse web complète en
 * http(s). Renvoie l'adresse normalisée, ou null si elle n'est pas valide.
 */
export function lienVideoValide(lien: string): string | null {
  const brut = lien.trim();
  if (!brut || brut.length > MAX_LIEN_VIDEO || /\s/.test(brut)) return null;
  try {
    const url = new URL(brut);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function chiffresTelephone(telephone: string): string | null {
  let chiffres = telephone.replace(/\D/g, '');
  if (chiffres.length === 11 && chiffres.startsWith('1')) chiffres = chiffres.slice(1);
  return chiffres.length === 10 ? chiffres : null;
}

/** Volontairement strict : aucun caractère qui pourrait servir à injecter un en-tête. */
const COURRIEL_VALIDE = /^[^\s@<>()[\]\\,;:"']+@[^\s@<>()[\]\\,;:"']+\.[^\s@<>()[\]\\,;:"']{2,}$/;

export type ChampCandidature =
  | 'prenom'
  | 'nom'
  | 'telephone'
  | 'courriel'
  | 'poste'
  | 'situation'
  | 'cv'
  | 'video'
  | 'consentement';

export interface ValeursCandidature {
  prenom: string;
  nom: string;
  telephone: string;
  courriel: string;
  poste: string;
  situation: string;
  /** Facultatif : lien vers une vidéo de présentation. */
  video: string;
  consentement: boolean;
}

export interface FichierCv {
  nom: string;
  taille: number;
  type: string;
}

export type ErreursCandidature = Partial<Record<ChampCandidature, string>>;

/** Messages en vouvoiement, affichés sous chaque champ. */
export function validerCandidature(
  v: ValeursCandidature,
  cv: FichierCv | null,
  slugsOuverts: string[],
): ErreursCandidature {
  const e: ErreursCandidature = {};

  const prenom = v.prenom.trim();
  if (!prenom) e.prenom = 'Veuillez inscrire votre prénom.';
  else if (prenom.length > MAX_NOM) e.prenom = `Votre prénom ne doit pas dépasser ${MAX_NOM} caractères.`;

  const nom = v.nom.trim();
  if (!nom) e.nom = 'Veuillez inscrire votre nom.';
  else if (nom.length > MAX_NOM) e.nom = `Votre nom ne doit pas dépasser ${MAX_NOM} caractères.`;

  const telephone = v.telephone.trim();
  if (!telephone) e.telephone = 'Veuillez inscrire votre numéro de téléphone.';
  else if (telephone.length > MAX_TELEPHONE || !chiffresTelephone(telephone))
    e.telephone = 'Veuillez inscrire un numéro de téléphone valide, à 10 chiffres.';

  const courriel = v.courriel.trim();
  if (!courriel) e.courriel = 'Veuillez inscrire votre adresse courriel.';
  else if (courriel.length > MAX_COURRIEL || !COURRIEL_VALIDE.test(courriel))
    e.courriel = 'Veuillez inscrire une adresse courriel valide, par exemple nom@exemple.com.';

  if (!v.poste || !slugsOuverts.includes(v.poste)) e.poste = 'Veuillez choisir le poste visé.';

  const situation = v.situation.trim();
  if (!situation) e.situation = 'Veuillez décrire brièvement une situation où vous avez réglé un problème.';
  else if (situation.length > MAX_SITUATION)
    e.situation = `Votre réponse ne doit pas dépasser ${MAX_SITUATION.toLocaleString('fr-CA')} caractères.`;

  if (!cv || cv.taille === 0) e.cv = 'Veuillez joindre votre CV.';
  else {
    const ext = extensionCv(cv.nom);
    const typeGenerique = !cv.type || cv.type === 'application/octet-stream';
    if (!ext || (!typeGenerique && !TYPES_CV[ext].includes(cv.type)))
      e.cv = 'Votre CV doit être un fichier PDF, DOC ou DOCX.';
    else if (cv.taille > MAX_CV_OCTETS) e.cv = 'Votre CV ne doit pas dépasser 4 Mo.';
  }

  if (v.video.trim() && !lienVideoValide(v.video))
    e.video = 'Veuillez coller un lien complet qui commence par https://, ou laissez ce champ vide.';

  if (!v.consentement) e.consentement = 'Veuillez cocher cette case pour envoyer votre candidature.';

  return e;
}
