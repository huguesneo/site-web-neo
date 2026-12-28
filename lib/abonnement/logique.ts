import type { Reponse } from '@/lib/continuite/api';
import { argent, dateLongue } from '@/lib/continuite/contenu';
import { ANNULE, PAS_CONFIRME, REFUSE, type ResultatFenetre } from '@/lib/helcim/fenetre';

/*
  Page /abonnement/carte : quel texte pour quelle réponse de `abonnement-carte`
  et de `paiement-confirmer` (contrat : docs/continuite-api.md du dépôt de
  l'app). Pur, testé par scripts/test-abonnement-carte.ts.

  Un paiement n'est dit « passé » que si le serveur répond `paye`.
*/

export type Abonnement = {
  // Absent : serveur d'avant Léo sur Helcim.
  produit?: string;
  forfait: string;
  // essai | actif | en_retard | suspendu
  statut: string;
  carte: { marque: string | null; quatre: string | null; expiration: string | null } | null;
  // Taxes comprises.
  montant_du_cents: number;
  // Un débit est parti sans réponse claire : ni dû, ni payé.
  en_verification: boolean;
  // `possible: false` avec une `fin` : annulation déjà programmée.
  annulation: { possible: boolean; fin: string | null };
  paiements: { date: string; montant_cents: number }[];
  // Taxes comprises.
  prochain_paiement?: Montant | null;
  // Léo seulement : 50 % sur le prochain paiement, une fois par cliente. `montant_cents` : ce qu'elle paierait, taxes comprises.
  offre_50?: { disponible: boolean; date: string | null; montant_cents: number | null };
};

export type Montant = { date: string; montant_cents: number };

const COURRIEL = 'info@neoperformance.ca';
export const LIEN_INVALIDE = `Ce lien n’est plus valide. Ouvre ton abonnement dans l’app ou écris-nous à ${COURRIEL}.`;

type Erreur = { type: 'invalide' } | { type: 'erreur'; message: string };

// ── Le jeton du lien ──

/**
 * Lit `t`, le retire de la barre d'adresse AVANT tout le reste, et le garde pour
 * cet onglet (sessionStorage) : recharger la page marche, un autre onglet non.
 * `null` : aucun jeton.
 */
export function prendreJeton(page: {
  href: string;
  nettoyer: (adresse: string) => void;
  garder: (jeton: string) => void;
  relire: () => string | null;
}): string | null {
  const url = new URL(page.href);
  const jeton = url.searchParams.get('t')?.trim();
  if (url.searchParams.has('t')) {
    url.searchParams.delete('t');
    page.nettoyer(url.pathname + url.search + url.hash);
  }
  try {
    if (!jeton) return page.relire() || null;
    page.garder(jeton);
  } catch {
    // stockage bloqué : la page marche, sauf si on la recharge
  }
  return jeton || null;
}

// ── Les réponses de abonnement-carte ──

function erreur(statut: number, debut: string): Erreur {
  // 400 : le jeton est abîmé (lien coupé), pas la requête.
  if (statut === 404 || statut === 400) return { type: 'invalide' };
  if (statut === 429) return { type: 'erreur', message: `${debut} Il y a eu trop d’essais : attends 15 minutes, puis réessaie.` };
  if (statut === 0) return { type: 'erreur', message: `${debut} Vérifie ta connexion Internet, puis réessaie.` };
  return { type: 'erreur', message: `${debut} Réessaie dans quelques minutes ou écris-nous à ${COURRIEL}.` };
}

export function lireEtat({ statut, corps }: Reponse): { type: 'ok'; abonnement: Abonnement } | Erreur {
  const a = corps as Partial<Abonnement>;
  const complet =
    typeof a.forfait === 'string' && typeof a.montant_du_cents === 'number' && !!a.annulation && Array.isArray(a.paiements);
  if (statut === 200 && complet) return { type: 'ok', abonnement: a as Abonnement };
  return erreur(statut, 'On n’arrive pas à afficher ton abonnement.');
}

export function lireOuverture({ statut, corps }: Reponse): { type: 'ok'; checkoutToken: string } | Erreur {
  if (statut === 200 && typeof corps.checkout_token === 'string' && corps.checkout_token) {
    return { type: 'ok', checkoutToken: corps.checkout_token };
  }
  return erreur(statut, 'La fenêtre sécurisée n’a pas pu s’ouvrir. Rien n’a été débité.');
}

export function lireAnnulation({ statut, corps }: Reponse): { type: 'ok' } | { type: 'refus'; message: string } | Erreur {
  if (statut === 200 && corps.ok === true) return { type: 'ok' };
  if (statut === 409 && typeof corps.message === 'string') return { type: 'refus', message: corps.message };
  // L'annulation est peut-être faite. La redemander est sans risque : même réponse.
  return erreur(statut, 'On n’a pas pu confirmer ton annulation.');
}

export function lireOffreAcceptee({ statut, corps }: Reponse): { type: 'ok' } | { type: 'refus'; message: string } | Erreur {
  if (statut === 200 && corps.ok === true) return { type: 'ok' };
  if (statut === 409 && typeof corps.message === 'string') return { type: 'refus', message: corps.message };
  // Le rabais est peut-être déjà noté. Le redemander est sans risque.
  return erreur(statut, 'On n’a pas pu confirmer ton rabais.');
}

// ── L'affichage ──

const STATUTS: Record<string, string> = {
  essai: 'Premier paiement à venir',
  actif: 'Actif',
  en_retard: 'Paiement en retard',
  suspendu: 'Suspendu',
};
export const texteStatut = (statut: string): string | null => STATUTS[statut] ?? null;

export function texteCarte(carte: Abonnement['carte']): string {
  if (!carte) return 'Aucune carte enregistrée';
  const nom = carte.quatre ? `${carte.marque ?? 'Carte'} se terminant par ${carte.quatre}` : (carte.marque ?? 'Carte enregistrée');
  return carte.expiration ? `${nom}, expire ${carte.expiration}` : nom;
}

// ── Léo ──

export const estLeo = (a: Abonnement): boolean => (a.produit ? a.produit === 'leo' : a.forfait === 'Léo');

const montant = (m?: { date?: string | null; montant_cents?: number | null } | null): Montant | null =>
  typeof m?.date === 'string' && typeof m.montant_cents === 'number' && m.montant_cents > 0
    ? { date: m.date, montant_cents: m.montant_cents }
    : null;

/** Léo seulement. Le serveur sait s'il en reste un, même après une annulation : on montre ce qu'il donne. */
export const prochainPaiement = (a: Abonnement): Montant | null => (estLeo(a) ? montant(a.prochain_paiement) : null);

/** L'offre à montrer avant de confirmer l'annulation. `null` : passer tout de suite à la confirmation. */
export const offre50 = (a: Abonnement): Montant | null =>
  estLeo(a) && a.annulation.possible && a.offre_50?.disponible === true ? montant(a.offre_50) : null;

export function texteOffre(a: Abonnement, offre: Montant): string {
  const habituel = prochainPaiement(a);
  const lieu = habituel && habituel.montant_cents > offre.montant_cents ? ` au lieu de ${argent(habituel.montant_cents)}` : '';
  return `Si tu gardes Léo, ton prochain paiement, le ${dateLongue(offre.date)}, sera de ${argent(offre.montant_cents)}${lieu}, taxes comprises. Ensuite, ton prix habituel revient. Tu peux annuler quand même plus tard.`;
}

export const texteOffreAcceptee = (m: Montant): string =>
  `C’est noté : ton prochain paiement, le ${dateLongue(m.date)}, sera de ${argent(m.montant_cents)}, taxes comprises.`;

// ── Changer de carte ──

/** Pendant la vérification d'un débit, une nouvelle carte attend. */
export const peutChangerCarte = (a: Abonnement): boolean => !a.en_verification;

/** Dit AVANT d'ouvrir la fenêtre : ce qui sera débité juste après. */
export function avantFenetre(a: Abonnement): string {
  if (a.en_verification) {
    return 'Un paiement est en cours de vérification. Tu n’as rien à faire pour le moment. Tu pourras changer ta carte quand ce sera terminé.';
  }
  if (a.montant_du_cents > 0) {
    return `Dès que ta nouvelle carte sera enregistrée, elle sera débitée de ${argent(a.montant_du_cents)} (taxes comprises), le montant dû.`;
  }
  return 'Rien ne sera débité aujourd’hui : ta nouvelle carte remplacera simplement l’ancienne.';
}

/** Ce qu'on a annoncé tient-il encore ? Relu au clic : la page est peut-être ouverte depuis hier. */
export const memeAnnonce = (vu: Abonnement, frais: Abonnement): boolean => avantFenetre(vu) === avantFenetre(frais);

export type Avis = { ton: 'succes' | 'attention' | 'erreur'; texte: string; peutReessayer: boolean };

const DEBITE: Record<string, Avis> = {
  rien: { ton: 'succes', texte: 'Ta nouvelle carte est enregistrée. Tu n’as rien à payer.', peutReessayer: true },
  paye: { ton: 'succes', texte: 'Ta nouvelle carte est enregistrée et ton paiement est passé. Merci !', peutReessayer: true },
  refuse: { ton: 'erreur', texte: 'Ta nouvelle carte est enregistrée, mais le paiement a été refusé. Essaie une autre carte.', peutReessayer: true },
  depassee: { ton: 'attention', texte: 'Cette fenêtre a été remplacée par une plus récente. Recharge la page et réessaie.', peutReessayer: true },
};
const EN_VERIFICATION: Avis = {
  ton: 'attention',
  texte: `Ta nouvelle carte est enregistrée. Le paiement est en cours de vérification. Ne réessaie pas : écris-nous à ${COURRIEL} si tu as une question.`,
  peutReessayer: false,
};

export function apresFenetre(issue: ResultatFenetre, debite?: string): Avis {
  if (issue.etat === 'approuve') {
    // Retrouvée à la fermeture : le serveur ne dit pas ce qui a été débité, l'état relu le montre.
    if (!debite) return { ton: 'attention', texte: 'On a bien reçu ta carte. Voici l’état de ton abonnement en ce moment.', peutReessayer: true };
    return DEBITE[debite] ?? EN_VERIFICATION;
  }
  const { etat, message } = issue;
  if (etat === 'erreur') {
    const texte = message === PAS_CONFIRME
      ? `Ta carte a été reçue, mais on n’a pas pu confirmer la suite. Ne recommence pas : écris-nous à ${COURRIEL}.`
      : message;
    return { ton: 'erreur', texte, peutReessayer: false };
  }
  if (message === ANNULE) return { ton: 'attention', texte: 'Ta carte n’a pas été changée et rien n’a été débité.', peutReessayer: true };
  if (message === REFUSE) return { ton: 'erreur', texte: 'Ta carte a été refusée. Rien n’a été débité : vérifie-la ou essaie une autre carte.', peutReessayer: true };
  return { ton: 'erreur', texte: message, peutReessayer: true };
}

// ── Annuler ──

/** Aujourd'hui à Montréal, AAAA-MM-JJ. */
export const aujourdhuiMontreal = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date());

const finLe = (fin: string) => `ton abonnement se termine le ${dateLongue(fin)}. Rien ne sera débité à partir de cette date.`;

/**
 * Changer de forfait et annuler se font dans l'app : le calcul, le 50 % offert et
 * la balance y sont. L'app s'ouvre sur le geste demandé. En retard ou suspendue,
 * elle annule ici : l'app ne le lui permet pas.
 *
 * Léo s'annule TOUJOURS ici : l'app envoie sur cette page, l'y renvoyer ferait
 * une boucle.
 */
export const URL_APP_WEB = 'https://app.neoperformance.ca';
export const lienApp = (geste: 'changer' | 'annuler'): string => `${URL_APP_WEB}/?tab=abonnement&geste=${geste}`;

export function choixAnnulation(a: Abonnement): { type: 'app' } | { type: 'possible' } | { type: 'programmee' | 'impossible'; texte: string } {
  const programmee = !a.annulation.possible && !!a.annulation.fin;
  if (!estLeo(a) && (a.statut === 'actif' || a.statut === 'essai') && !a.en_verification && !programmee) return { type: 'app' };
  if (a.annulation.possible) return { type: 'possible' };
  if (a.annulation.fin) return { type: 'programmee', texte: `Ton annulation est faite : ${finLe(a.annulation.fin)}` };
  if (a.en_verification) {
    return { type: 'impossible', texte: 'Tu ne peux pas annuler pendant qu’un paiement est en cours de vérification. Reviens un peu plus tard.' };
  }
  if (estLeo(a)) return { type: 'impossible', texte: `Tu ne peux pas annuler ici pour le moment. Écris-nous à ${COURRIEL}.` };
  return {
    type: 'impossible',
    texte: `Tu ne peux pas annuler ici pour le moment, par exemple parce que ton engagement est encore en cours. Une question ? Écris-nous à ${COURRIEL}.`,
  };
}

/** Dit AVANT de confirmer l'annulation. */
export function avisAnnulation(a: Abonnement, aujourdhui: string): string {
  const { fin } = a.annulation;
  if (fin && fin > aujourdhui) {
    return `Si tu annules, ${finLe(fin)} Tu gardes ton accès jusque-là.`;
  }
  const impaye = a.montant_du_cents > 0 ? ` Le montant dû de ${argent(a.montant_du_cents)} ne te sera pas facturé.` : '';
  return `Si tu annules, ton abonnement et ton accès se terminent tout de suite.${impaye}`;
}

/** Le bouton vient d'apparaître sous le doigt : c'est la fin d'un double-clic, pas une réponse. */
export const tropTot = (depuis: number, maintenant = Date.now()): boolean => maintenant - depuis < 700;
