'use client';

/**
 * Paiement HelcimPay.js : ouvre la fenêtre Helcim par-dessus le Checkout (le
 * client reste sur neoperformance.ca), écoute ses événements et fait confirmer
 * le paiement par notre serveur. Aucune donnée de carte ne passe par le site.
 */

import { chargerHelcim, ouvrirFenetreHelcim } from '@/lib/helcim/fenetre';

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; json: Record<string, unknown> }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json };
}

export async function payWithHelcim(args: {
  orderId: string | number;
  /** Rendue par create-order pour une commande de NEO Hub. */
  preuve?: string;
  /** Appelé dès que Helcim a approuvé, avant la confirmation serveur (quelques secondes). */
  onConfirming?: () => void;
}): Promise<{ approved: true } | { approved: false; error: string }> {
  const { orderId, preuve, onConfirming } = args;
  try {
    await chargerHelcim();
  } catch {
    return { approved: false, error: 'Le module de paiement Helcim n’a pas pu se charger. Vérifie ta connexion, puis réessaie.' };
  }

  const init = await postJson('/api/hcm/initialize', { orderId, preuve }).catch(() => null);
  const checkoutToken = init?.json?.checkoutToken;
  if (!init?.ok || typeof checkoutToken !== 'string') {
    return { approved: false, error: String(init?.json?.error || 'Le paiement n’a pas pu être lancé. Aucun montant n’a été prélevé : réessaie dans un instant.') };
  }
  if (!window.appendHelcimPayIframe) return { approved: false, error: 'Le module de paiement Helcim n’a pas pu se charger. Réessaie.' };

  const r = await ouvrirFenetreHelcim({
    checkoutToken,
    commeBoutique: true,
    onConfirmation: onConfirming,
    confirmer: async (rawDataResponse) => {
      const conf = await postJson('/api/hcm/confirm', { orderId, rawDataResponse });
      const error = conf.json?.error;
      return { ok: conf.ok && conf.json.approved === true, message: error ? String(error) : undefined };
    },
    abandonner: async () => {
      const ab = await postJson('/api/hcm/abandon', { orderId, checkoutToken }).catch(() => null);
      // Le webhook a déjà appliqué le paiement : c'est un succès, ne pas inviter à repayer.
      return { paye: ab?.json?.paid === true };
    },
  });
  return r.etat === 'approuve' ? { approved: true } : { approved: false, error: r.message };
}
