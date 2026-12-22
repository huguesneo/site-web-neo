import { poster } from '@/lib/continuite/api';
import { lireAnnulation, lireEtat, lireOuverture } from './logique';

/*
  Endpoint `abonnement-carte` de l'app NEO. Le jeton vaut accès à l'abonnement :
  toujours dans le corps, jamais dans une adresse ni dans un journal.
*/
const appeler = (jeton: string, action: 'lire' | 'ouvrir' | 'annuler') => poster('abonnement-carte', { jeton, action });

export const lireAbonnement = async (jeton: string) => lireEtat(await appeler(jeton, 'lire'));
/** Une fenêtre qui enregistre une carte (0 $) ; `payer` (lib/helcim/paiement.ts) la termine. */
export const ouvrirNouvelleCarte = async (jeton: string) => lireOuverture(await appeler(jeton, 'ouvrir'));
/** Peut être redemandé sans risque : même réponse. */
export const annulerAbonnement = async (jeton: string) => lireAnnulation(await appeler(jeton, 'annuler'));
