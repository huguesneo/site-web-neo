/** Le prix calculé par NEO Hub, tel que la page de paiement le montre. Utilisé par le navigateur. */
import type { Devis } from './commandes';

export type { Devis };

export const montantsDuDevis = (d: Devis) => ({
  sousTotal: d.sous_total_cents / 100,
  rabaisCode: d.rabais.code / 100,
  rabaisClient: d.rabais.client / 100,
  rabaisCarte: d.rabais.carte / 100,
  promo: 0,
  livraison: d.livraison_cents / 100,
  taxes: Object.entries(d.taxes).filter(([, cents]) => cents > 0).map(([nom, cents]) => ({ nom, montant: cents / 100 })),
  total: d.total_cents / 100,
});
