// Types du contrat d'API NEO Continuité (Supabase Edge Functions de l'app NEO).
// Le contrat est fixé côté app : ne pas renommer les champs ici.

export type Palier = 'continuite' | 'continuite_plus' | 'continuite_extra';
export type Duree = 'mensuel' | '6_mois' | '12_mois';

export type Prix = {
  palier: Palier;
  duree: Duree;
  montant_mensuel_cents: number;
  price_id: string;
  inclus: string[];
  // Prix d'un suivi additionnel de 30 minutes pour ce palier.
  suivi_additionnel_cents?: number | null;
};

export type Utm = {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
};

export type Coordonnees = {
  prenom: string;
  nom: string;
  courriel: string;
  telephone: string;
};

export type CheckoutPublicRequete = Coordonnees & {
  price_id: string;
  turnstile_token: string;
  utm: Utm;
};

export type CheckoutNaturoRequete = Partial<Coordonnees> & {
  jeton: string;
  price_id: string;
  utm: Utm;
};

// Réponse du mode aperçu de continuite-checkout-naturo ({ jeton, apercu: true }).
// `cliente` vaut null si le jeton ne porte pas de cliente ; le courriel est masqué.
// `date_premier_paiement` (YYYY-MM-DD) : début de la semaine 15 si la cliente
// est en programme avant la semaine 15, sinon absent ou null.
export type ApercuNaturo = {
  naturo_prenom: string | null;
  cliente: { prenom: string; nom: string; courriel: string } | null;
  date_premier_paiement?: string | null;
};

// Rencontre à la carte (sans abonnement). `jeton` seulement depuis la page naturo.
export type CheckoutCarteRequete = Coordonnees & {
  turnstile_token?: string;
  jeton?: string;
  utm: Utm;
};

// Le serveur choisit le processeur à chaque vente : le site lit la réponse, il
// ne devine rien.
export type CheckoutReponse =
  // Stripe Checkout intégré.
  | { client_secret: string }
  // Fenêtre HelcimPay.js. `session_id` : « hlc_<uuid> ».
  | { processeur: 'helcim'; checkout_token: string; session_id: string }
  // Déjà payé dans une fenêtre précédente : ne rien ouvrir.
  | { deja_paye: true; session_id: string };

export type Session = {
  // complete | ouverte | expiree | a_verifier. Seul « complete » permet de dire bienvenue.
  statut: string;
  // Avec « a_verifier » seulement : recu | aucun | rembourse | inconnu.
  paiement?: string | null;
  // « a_la_carte » pour une rencontre sans abonnement, « leo » pour Léo ; absent sinon.
  type?: string | null;
  palier: Palier | null;
  duree: Duree | null;
  date_premier_paiement: string | null;
};

export type CodeErreur =
  | 'captcha_invalide'
  | 'trop_de_tentatives'
  | 'prix_invalide'
  | 'jeton_invalide'
  | 'jeton_expire'
  | 'erreur_serveur'
  | 'reseau';
