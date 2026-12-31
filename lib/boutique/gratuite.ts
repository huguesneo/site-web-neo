/**
 * Finir une commande payée au complet par une carte-cadeau ou un code, depuis le navigateur.
 * Sans réponse claire, la carte a peut-être déjà payé : on garde la même commande et on la
 * redemande (elle n'est jamais débitée deux fois), au lieu d'en créer une deuxième.
 */
export type Finie = { etat: 'payee' } | { etat: 'refusee' | 'incertaine'; erreur: string };

const INCERTAINE = 'La réponse n’est pas arrivée. Clique de nouveau pour vérifier ta commande : ta carte-cadeau ne sera pas débitée deux fois.';

export async function finirCommandeGratuite(orderId: number, appeler: typeof fetch = fetch, preuve?: string): Promise<Finie> {
  try {
    const res = await appeler('/api/checkout/complete-free-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, ...(preuve ? { preuve } : {}) }),
    });
    const r = await res.json().catch(() => null);
    // « paid » : un essai d'avant avait réussi, seule sa réponse s'était perdue.
    if (r?.paid || (res.ok && r?.approved)) return { etat: 'payee' };
    if (!r || res.status >= 500) return { etat: 'incertaine', erreur: INCERTAINE };
    return { etat: 'refusee', erreur: r.error || 'La commande n’a pas pu être finalisée. Réessaie.' };
  } catch {
    return { etat: 'incertaine', erreur: INCERTAINE };
  }
}

/** Une commande restée sans réponse, et ce qu'elle contenait. */
export interface EnAttente { orderId: number; giftApplied: number; cle: string; preuve?: string }

/** La commande à redemander si rien n'a changé depuis, sinon null. */
export const memeEssai = (attente: EnAttente | null, cle: string) => (attente?.cle === cle ? attente : null);
