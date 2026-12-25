/*
  La page de réservation : comment y arriver, et quel écran montrer. Une vente
  Stripe (« cs_… ») et une vente Helcim (« hlc_… ») suivent les mêmes règles.
*/

export const urlReserver = (sessionId: string) =>
  `/evaluation-reprise/reserver?session_id=${encodeURIComponent(sessionId)}`;

export type EcranReserver = 'payee' | 'non_payee' | 'remboursee' | 'en_attente';

// « ouverte » vient du contrat d'origine ; les valeurs Stripe brutes sont acceptées par prudence.
const NON_PAYEE = ['ouverte', 'expiree', 'open', 'expired'];
// Paiement pas confirmé : ne jamais l'annoncer payé, ne jamais inviter à repayer sans condition.
const EN_ATTENTE = ['en_attente', 'a_verifier'];

/** Un statut inconnu ouvre l'agenda : le serveur refuse lui-même de réserver une vente non payée. */
export function ecranReserver(statut: string): EcranReserver {
  if (NON_PAYEE.includes(statut)) return 'non_payee';
  if (EN_ATTENTE.includes(statut)) return 'en_attente';
  return statut === 'remboursee' ? 'remboursee' : 'payee';
}

/** Le lien ne mène à aucun paiement. Tout autre code est une panne : le paiement est peut-être bien là. */
export const paiementIntrouvable = (code: string) => ['session_invalide', 'session_introuvable'].includes(code);
