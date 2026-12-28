/*
  Une fenêtre Helcim s'est ouverte dans ce navigateur, et on ne sait pas encore
  si le paiement est passé. Tant que cette note existe, la page ne propose JAMAIS
  les formulaires GHL : eux ne voient pas un paiement Helcim, et la cliente
  paierait deux fois. Racheter par Helcim reste permis : le serveur vérifie
  d'abord les fenêtres précédentes de ce courriel.

  Gardée 24 h pour tous les onglets, sans aucune donnée personnelle : une heure.
  Stockage absent ou abîmé : aucune note, la page marche quand même.
*/

const CLE = 'neo_leo_fenetre';
const DUREE_MS = 24 * 3600_000;

export const PAIEMENT_A_VERIFIER =
  'Un paiement a été commencé ici, et on n’arrive pas à le vérifier pour l’instant. Pour ne pas payer deux fois, réessaie dans quelques minutes ou écris-nous à info@neoperformance.ca.';

export function noterFenetre(maintenant = Date.now()): void {
  try {
    window.localStorage.setItem(CLE, String(maintenant));
  } catch {
    // stockage bloqué
  }
}

export function oublierFenetre(): void {
  try {
    window.localStorage.removeItem(CLE);
  } catch {
    // stockage bloqué
  }
}

export function fenetreNotee(maintenant = Date.now()): boolean {
  try {
    const le = Number(window.localStorage.getItem(CLE));
    return le > 0 && Math.abs(maintenant - le) < DUREE_MS;
  } catch {
    return false;
  }
}
