import type { Session } from './types';

/*
  La page de remerciement : quel écran, quel texte. « Bienvenue » promet un
  accès, donc `complete` seulement. Un statut inconnu (l'app plus récente que le
  site) ne promet rien. Contrat : docs/continuite-api.md du dépôt de l'app, 5.
*/

export type EcranMerci = 'bienvenue' | 'non_termine' | 'a_verifier';

// Le contrat renvoie « ouverte » ou « expiree » ; les valeurs Stripe brutes sont acceptées par prudence.
const NON_TERMINE = ['ouverte', 'expiree', 'open', 'expired'];

export function ecranMerci(session: Pick<Session, 'statut'>): EcranMerci {
  if (session.statut === 'complete') return 'bienvenue';
  return NON_TERMINE.includes(session.statut) ? 'non_termine' : 'a_verifier';
}

const ECRIS_NOUS = 'Une question ? Écris-nous à info@neoperformance.ca.';

export function texteVerification(session: Pick<Session, 'paiement' | 'type'>): { titre: string; lignes: string[] } {
  const raison =
    session.type === 'a_la_carte'
      ? 'Ta rencontre n’est pas encore créditée : une vérification est nécessaire.'
      : 'Ton inscription n’est pas encore activée : tu as peut-être déjà un abonnement actif, ou une vérification est nécessaire.';
  switch (session.paiement) {
    case 'recu':
      return {
        titre: 'Ton paiement a été reçu',
        lignes: [raison, 'Notre équipe va te contacter. Ne repaie pas.', ECRIS_NOUS],
      };
    case 'aucun':
      return {
        titre: 'Ta carte a été enregistrée',
        lignes: [raison, 'Aucun montant n’a été débité. Notre équipe va te contacter : pas besoin de recommencer.', ECRIS_NOUS],
      };
    case 'rembourse':
      return {
        titre: 'Ton paiement a été remboursé',
        lignes: ['Rien n’a été activé avec ce paiement.', ECRIS_NOUS],
      };
    default:
      return {
        titre: 'On vérifie ton inscription',
        lignes: ['Notre équipe regarde ton dossier et va te contacter. Ne repaie pas.', ECRIS_NOUS],
      };
  }
}
