import type { Reponse } from '@/lib/continuite/api';
import { MESSAGES } from '@/lib/continuite/erreurs';
import type { CheckoutReponse } from '@/lib/continuite/types';
import { MESSAGE_COURRIEL_INVALIDE } from '@/lib/evaluation-reprise/courriel';
import { suiteCheckout } from '@/lib/helcim/paiement';

/*
  Page /abonnement-leo : quel formulaire montrer, et quoi faire de chaque
  réponse de `leo-offre` et de `leo-checkout` (contrat : docs/continuite-api.md
  du dépôt de l'app). Pur, testé par scripts/test-leo-helcim.ts.
*/

export type Formule = 'mensuel' | 'annuel';
/** `suspens` : un paiement Helcim est peut-être passé, et GHL ne le verrait pas (fenetre.ts). */
export type Formulaire = 'helcim' | 'ghl' | 'suspens';
/** `totaux` : en cents, taxes comprises. */
export type OffreLeo = { processeur: 'helcim' | 'stripe'; totaux: Record<Formule, number> };

/** `null` : panne ou réponse illisible. Il faut les deux totaux : la cliente les voit avant de payer. */
export function lireOffre({ statut, corps }: Reponse): OffreLeo | null {
  const { processeur, offre } = corps;
  if (statut !== 200 || (processeur !== 'helcim' && processeur !== 'stripe') || !Array.isArray(offre)) return null;
  const total = (formule: Formule): number => {
    const cents = offre.find((o) => o?.formule === formule)?.total_cents;
    return Number.isInteger(cents) && cents > 0 ? cents : 0;
  };
  const totaux = { mensuel: total('mensuel'), annuel: total('annuel') };
  return totaux.mensuel && totaux.annuel ? { processeur, totaux } : null;
}

/** La page d'essai de l'équipe, tant que Léo est fermé chez Helcim. Le serveur décide quand même qui peut acheter. */
export const estEssai = (recherche: string): boolean => new URLSearchParams(recherche).get('essai') === '1';

/**
 * Les formulaires GHL, sauf si le serveur vend par Helcim ou pour un essai.
 * `leo-offre` en panne : GHL, même pour un essai. Sans elle, on ne connaît pas
 * le total, et personne ne paie sans l'avoir vu.
 */
export function choisirFormulaire(offre: OffreLeo | null, essai: boolean, fenetreNotee = false): Formulaire {
  return offre && (offre.processeur === 'helcim' || essai) ? 'helcim' : versGhl(fenetreNotee);
}

/** Les formulaires GHL, sauf si un paiement Helcim est peut-être passé. */
export const versGhl = (fenetreNotee: boolean): Formulaire => (fenetreNotee ? 'suspens' : 'ghl');

export type SuiteVente =
  | { type: 'helcim'; checkoutToken: string; sessionId: string }
  // Déjà payé dans une fenêtre précédente : ne rien ouvrir.
  | { type: 'merci'; sessionId: string }
  // Le serveur ne vend pas par Helcim à ce courriel : formulaires GHL.
  | { type: 'formulaire' }
  // Ce courriel ne peut pas acheter Léo.
  | { type: 'courriel'; message: string }
  | { type: 'erreur'; message: string };

/** Les textes du serveur vouvoient, sauf celui du courriel refusé : le nôtre d'abord quand le code est connu. */
const TEXTES: Record<string, string> = { ...MESSAGES, courriel_invalide: MESSAGE_COURRIEL_INVALIDE };

const NON_ADMISSIBLE = 'Léo ne peut pas être activé avec ce courriel. Si tu as déjà Léo, ouvre ton abonnement dans l’app NEO. Sinon, utilise le courriel de ton compte NEO ou écris-nous.';

/** Dans tous les cas sauf `merci`, rien n'a été débité : la fenêtre n'est pas encore ouverte. */
export function lireVente({ statut, corps }: Reponse): SuiteVente {
  if (statut === 200) {
    if (corps.formulaire === true) return { type: 'formulaire' };
    const suite = suiteCheckout(corps as CheckoutReponse);
    if (suite && suite.type !== 'stripe') return suite;
  }
  const message = typeof corps.message === 'string' && corps.message ? corps.message : null;
  if (statut === 409) return { type: 'courriel', message: message ?? NON_ADMISSIBLE };
  if (statut === 0) return { type: 'erreur', message: MESSAGES.reseau };
  const connu = typeof corps.erreur === 'string' && Object.hasOwn(TEXTES, corps.erreur) ? TEXTES[corps.erreur] : null;
  return { type: 'erreur', message: connu ?? message ?? MESSAGES.erreur_serveur };
}
