# Léo sur Helcim (lot 4) : conception

Approuvée par Hugues le 2026-12-28 (plan en mots simples du 2026-12-25, puis « ok »). Complète la section 13 de `2026-12-22-continuite-helcim-design.md`. Ce document fixe les choix que cette section laissait ouverts.

## But

Les NOUVELLES ventes de Léo (29,99 $ par mois, 279,99 $ par an, plus taxes) passent par Helcim. L'app débite chaque date de paiement. Les abonnées Stripe actuelles restent chez Stripe, sans aucun changement.

Hors portée : migrer les abonnées Stripe, un champ code promo, une nouvelle version mobile, un changement dans GHL.

Échec même si « ça marche » : débiter quelqu'un qui n'obtient pas son accès, débiter deux fois, ou changer la réponse de `stripe-webhook` pour Léo.

## Approches

1. **Prolonger le moteur Helcim de NEO Continuité (retenue).** `helcim_abonnements` et `helcim_echeances` acceptent déjà `produit = 'leo'`. On ajoute la branche Léo là où le code suppose NEO Continuité. Un seul moteur de débit, de refus et d'annulation.
2. **Un moteur Léo à part.** Isolé, mais recopie les protections contre le double débit. Écartée : deux copies divergeraient.
3. **Les abonnements récurrents de Helcim.** Moins de code, mais l'annulation, l'offre de 50 % et les reçus seraient à refaire. Écartée dès le lot 1.

## Décisions

- **Prix.** Un seul module, `_shared/leoPrix.ts`. Le nom envoyé à Make est le nom exact de l'article QuickBooks : « Abonnement Léo mensuel », « Abonnement Léo annuel ».
- **Accès.** Chaque paiement écrit une trace `subscription_payments` (`kind = 'abonnement_leo'`, `type = 'leo'`, `compte = false`, `source = 'helcim'`) et une entente `abonnement_leo` de 1 ou 12 mois, chaînée à la fin d'accès actuelle, SANS `source_payment_id`. **L'entente prend pour `id` l'id de l'échéance** : la clé primaire refuse une deuxième entente si le paiement est rejoué. Aucune migration.
- **Dossier exigé avant de payer.** Aucun dossier, plusieurs dossiers, ou Léo/NEO Continuité déjà vivant (Stripe ou Helcim) : même refus 409, rien n'est ouvert : « Léo ne peut pas être activé avec ce courriel. Utilise celui de ton compte NEO ou écris-nous. » Ces contrôles passent après Turnstile, les limites, les coordonnées et le choix du processeur.
- **Léo fermé chez Helcim.** `leo-offre` répond `processeur: 'stripe'` et la page montre les formulaires GHL. Une testeuse ouvre `/abonnement-leo?essai=1` : la page montre le nouveau formulaire, et `leo-checkout` ne vend que si le courriel est dans `HELCIM_TESTEURS`. Sinon il répond `{ "formulaire": true }` et la page revient aux formulaires GHL. `leo-offre` en panne : formulaires GHL.
- **Annulation.** Sur `/abonnement/carte` (page existante), pas dans l'app : l'app renvoie déjà Léo vers cette page. Fin à la fin de la période payée.
- **Offre de 50 %.** Montrée avant de confirmer l'annulation, sur le prochain paiement, une fois par cliente. Le verrou est la ligne d'échéance du geste (`geste.type = 'retention'`, payée) sur n'importe quel abonnement Léo Helcim de la cliente : distinct de `continuite_retention`, aucune migration. Aucune trace `continuite_demandes` ni tag GHL : elles exigent un palier.
- **Slack.** Un message à chaque paiement Léo, renouvellements compris, dans le canal des alertes de paiement, avec « (test) » pour un montant de test.
- **Carte refusée.** Mécanique existante, inchangée (jours 0, 3, 6, puis suspension).
- **Reçu.** Make, scénario 4964093 : l'article est choisi par `prix_nom` quand `type = 'leo'`.

## Laissé au bâtisseur

La forme interne des modules et les textes d'erreur secondaires, dans le ton du site (tutoiement, mots simples, aucun tiret cadratin).
