import { poster, type Reponse } from '@/lib/continuite/api';
import type { CheckoutReponse } from '@/lib/continuite/types';
import { ouvrirFenetreHelcim, type ResultatFenetre } from './fenetre';

/*
  Payer (ou enregistrer une carte) dans la fenêtre HelcimPay.js, confirmé par
  l'app NEO : `paiement-confirmer` et `paiement-abandonner`. Contrat :
  docs/continuite-api.md du dépôt de l'app, « Deux processeurs ».

  Le statut HTTP dit si la cliente peut repayer. Dans le doute, non.
*/

export type SuiteCheckout =
  | { type: 'stripe'; clientSecret: string }
  | { type: 'helcim'; checkoutToken: string; sessionId: string }
  | { type: 'merci'; sessionId: string };

/** Quoi faire de la réponse d'un endpoint de vente. `null` : réponse illisible, ne rien ouvrir. */
export function suiteCheckout(r: CheckoutReponse): SuiteCheckout | null {
  if (!r) return null;
  if ('client_secret' in r && r.client_secret) return { type: 'stripe', clientSecret: r.client_secret };
  if ('deja_paye' in r && r.deja_paye && r.session_id) return { type: 'merci', sessionId: r.session_id };
  if ('processeur' in r && r.processeur === 'helcim' && r.checkout_token && r.session_id) {
    return { type: 'helcim', checkoutToken: r.checkout_token, sessionId: r.session_id };
  }
  return null;
}

export const urlMerci = (sessionId: string) => `/continuite/merci?session_id=${encodeURIComponent(sessionId)}`;

/**
 * Le texte de l'app, à afficher tel quel. Absent pour une réponse qui ne vient
 * pas d'elle (passerelle), et pour 400 et 405 : leur texte est technique ou
 * invite à réessayer, alors que la cliente a peut-être payé.
 */
function texteDuServeur({ statut, corps }: Reponse): string | undefined {
  if (statut === 400 || statut === 405) return undefined;
  return typeof corps.erreur === 'string' && typeof corps.message === 'string' ? corps.message : undefined;
}

/** Ce que l'attente couvre : la confirmation d'une réponse, ou la vérification d'une fenêtre fermée. */
export type Attente = 'confirmation' | 'verification';

/** `debite` : pour une nouvelle carte, ce qu'est devenue la période impayée. */
export async function payer(a: {
  checkoutToken: string;
  /** Quel achat, pour `verifierFenetre`. */
  pour?: string;
  onAttente: (quoi: Attente) => void;
}): Promise<ResultatFenetre & { debite?: string }> {
  let debite: string | undefined;
  const issue = await ouvrirFenetreHelcim({
    checkoutToken: a.checkoutToken,
    pour: a.pour,
    onConfirmation: () => a.onAttente('confirmation'),
    onFermeture: () => a.onAttente('verification'),
    confirmer: async (reponse) => {
      const r = await poster('paiement-confirmer', { checkout_token: a.checkoutToken, reponse });
      if (r.statut === 200 && r.corps.ok === true) {
        if (typeof r.corps.debite === 'string') debite = r.corps.debite;
        return { ok: true };
      }
      // 402 : le seul refus où rien n'a été débité à coup sûr.
      return { ok: false, refuse: r.statut === 402, message: texteDuServeur(r) };
    },
    abandonner: async () => {
      const r = await poster('paiement-abandonner', { checkout_token: a.checkoutToken });
      if (r.statut === 200 && typeof r.corps.paye === 'boolean') return { paye: r.corps.paye };
      return { paye: null, message: texteDuServeur(r) };
    },
  });
  return debite ? { ...issue, debite } : issue;
}
