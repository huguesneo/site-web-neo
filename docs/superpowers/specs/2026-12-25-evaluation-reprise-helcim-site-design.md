# Évaluation de reprise sur Helcim : partie site

Complète la section 12 de `2026-12-22-continuite-helcim-design.md`. Plan montré à Hugues et accepté le 2026-12-25, avec une consigne : **ne pas toucher au code de l'app NEO** tant que l'autre conversation n'a pas tout mis sur main.

## Pourquoi

NEO quitte Stripe pour Helcim. L'évaluation de reprise (99 $ + taxes) suit NEO Continuité et Suivi à la carte. Le parcours de la cliente ne change pas : elle paie, puis choisit son moment.

## Ce que le site doit faire

1. **Page de paiement.** Comprendre les trois réponses possibles de `evaluation-reprise-checkout`, les mêmes que pour NEO Continuité : `{ client_secret }` (Stripe, comme aujourd'hui), `{ processeur: 'helcim', checkout_token, session_id }` (fenêtre Helcim) et `{ deja_paye: true, session_id }` (aller réserver, sans payer de nouveau).
2. **Après un paiement Helcim approuvé**, remplacer la page par `/evaluation-reprise/reserver?session_id=…`. « Précédent » ne ramène pas au paiement.
3. **Issue incertaine.** Plus aucun formulaire : « Ne repaie pas », gardé 24 h dans l'onglet, partagé avec NEO Continuité.
4. **Page de réservation.**
   - `en_attente` n'est plus pris pour un paiement réussi. La page revérifie seule quelques fois, puis explique quoi faire.
   - Une panne ne dit plus « Nous ne trouvons pas ton paiement ».
5. **Texte.** « Paiement sécurisé. Ta carte n'est jamais conservée par NEO. », sans nommer le processeur.

Tant que le serveur répond `{ client_secret }`, rien ne change pour les clientes : le site peut être publié avant l'app.

## Hors de ce lot

Le code de l'app NEO, Make, GHL, la base, Léo, le retrait de la simulation locale.

## Approches

- **Réutiliser le moteur de NEO Continuité** (`suiteCheckout`, `payerVente`, `verifierFenetre`, `EcranAttente`, `PaiementBloque`). **Retenue** : déjà éprouvée avec de vrais paiements, et le serveur commun (`paiement-confirmer`, `paiement-abandonner`) est le même.
- Une fenêtre propre à l'évaluation : deux codes de paiement à garder pareils. Écartée.
- La fenêtre Helcim de la boutique : elle passe par le serveur du site, qui ne connaît ni les ententes ni GHL. Écartée.

## Ce que l'app devra rendre (à bâtir plus tard)

| Endpoint | Réponse |
| --- | --- |
| `evaluation-reprise-checkout` | une des trois réponses ci-dessus |
| `evaluation-reprise-session`, vente `hlc_…` | `payee` ; `remboursee`, même en partie ; `en_attente` si elle est payée mais pas encore traitée ; `expiree` si rien n'a été payé |
| les trois endpoints de réservation, si Stripe ou Helcim ne répond pas | code `verification_indisponible`, avec un message qui dit de réessayer dans un instant. Jamais `session_invalide` |
