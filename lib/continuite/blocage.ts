import { payer, type Attente } from '@/lib/helcim/paiement';

/*
  « Ne repaie pas » doit survivre à un rechargement : sinon le formulaire
  revient sans avertissement, et un autre courriel ou l'autre produit échappe à
  la vérification du serveur. Gardé pour cet onglet, 24 h, sans aucune donnée
  personnelle : le message et l'heure. Parcours Helcim seulement.

  Stockage absent ou abîmé : aucun blocage gardé, la page marche quand même.
*/

const CLE = 'neo_continuite_blocage';
const DUREE_MS = 24 * 3600_000;

/** Gardé tant que l'issue n'est pas connue : c'est ce que montre une page rechargée trop tôt. */
export const EN_SUSPENS =
  'Cette page s’est fermée avant la fin de la vérification de ton paiement. Il est peut-être passé. Ne repaie pas : écris-nous à info@neoperformance.ca.';

export function garderBlocage(message: string, maintenant = Date.now()): void {
  try {
    window.sessionStorage.setItem(CLE, JSON.stringify({ message, le: maintenant }));
  } catch {
    // stockage bloqué
  }
}

export function effacerBlocage(): void {
  try {
    window.sessionStorage.removeItem(CLE);
  } catch {
    // stockage bloqué
  }
}

/** Le message à montrer à la place du formulaire. À lire dans le navigateur seulement. */
export function lireBlocage(maintenant = Date.now()): string | null {
  try {
    const b = JSON.parse(window.sessionStorage.getItem(CLE) ?? 'null') as { message?: unknown; le?: unknown } | null;
    if (!b || typeof b.message !== 'string' || !b.message || typeof b.le !== 'number') return null;
    if (Math.abs(maintenant - b.le) < DUREE_MS) return b.message;
    effacerBlocage();
  } catch {
    // stockage bloqué ou contenu abîmé
  }
  return null;
}

/** `payer`, avec un blocage gardé dès que la fenêtre répond et jusqu'à une issue sûre. */
export async function payerVente(a: { checkoutToken: string; pour?: string; onAttente: (quoi: Attente) => void }) {
  const issue = await payer({
    checkoutToken: a.checkoutToken,
    pour: a.pour,
    onAttente: (quoi) => {
      garderBlocage(EN_SUSPENS);
      a.onAttente(quoi);
    },
  });
  if (issue.etat === 'erreur') garderBlocage(issue.message);
  else effacerBlocage();
  return issue;
}
