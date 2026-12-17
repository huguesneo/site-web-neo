# Paiement de la boutique : Stripe en remplacement de Moneris (avec interrupteur)

Date : 2026-12-17. Conception approuvée par Hugues dans la conversation.

## Pourquoi

Moneris est en panne depuis environ trois jours, sans date de retour : la boutique (`/checkout`) ne peut plus encaisser. Le compte Stripe de NEO (neoperformance.ca) existe déjà et sert pour `/continuite` et `/evaluation-reprise`.

## Objectifs

- La boutique encaisse par carte avec Stripe.
- **Le client reste sur notre site** du début à la fin, sans redirection vers une page Stripe.
- Un interrupteur permet de revenir à Moneris quand il reviendra, sans toucher au code.
- Les règles actuelles sont conservées : montant relu dans WooCommerce, carte-cadeau (paiement fractionné), annulation de la commande sur refus, notes de commande, statut `completed` pour les commandes de cartes-cadeaux seulement.

## Hors objectifs

- Retirer ou réécrire le code Moneris (il reste intact).
- Toucher aux paiements Stripe de `/continuite` et `/evaluation-reprise` (ils vivent dans des fonctions Supabase hors de ce dépôt).
- Remboursements, abonnements, autres moyens de paiement (Apple Pay, etc.) : possibles plus tard.

## Contraintes

- La clé secrète Stripe doit être ajoutée aux variables Netlify par Hugues (`STRIPE_SECRET_KEY`), ainsi que le secret du webhook (`STRIPE_WEBHOOK_SECRET`). Le webhook est créé côté Stripe, vers `https://www.neoperformance.ca/api/stripe/webhook`.
- Aucun montant n'est accepté du navigateur : il est toujours relu depuis WooCommerce, moins la carte-cadeau.
- Devise : CAD.
- Changer `PAYMENT_PROVIDER` demande un redéploiement Netlify (quelques minutes).

## Approches considérées

1. **Formulaire Stripe intégré dans la page actuelle (Payment Element). Choisie.** Le client reste sur la page, garde l'écran de succès et la carte-cadeau actuels. La carte est saisie dans un cadre sécurisé Stripe.
2. Checkout intégré (Embedded Checkout), comme `/continuite`. Plus simple, mais moins souple pour le paiement fractionné par carte-cadeau.
3. Redirection vers la page Stripe hébergée. Le plus rapide, mais le client quitte le site : refusé par Hugues.

## Conception

- **Interrupteur** : variable `PAYMENT_PROVIDER` (`moneris` ou `stripe`), lue par le serveur et exposée au Checkout par une petite route. Valeur par défaut : `moneris`, pour ne rien changer tant qu'on n'a pas basculé.
- **`POST /api/stripe/payment-intent`** : reçoit l'identifiant de commande, relit le total WooCommerce, retranche la carte-cadeau (revérifie le solde), crée un PaymentIntent en CAD avec l'identifiant de commande en métadonnée et une clé d'idempotence liée à la commande, renvoie le `clientSecret`.
- **Checkout** : quand le fournisseur est `stripe`, il affiche le Payment Element de Stripe à la place de l'iframe Moneris, puis confirme le paiement sans quitter la page. Les autres textes « Moneris sécurisé » suivent le fournisseur.
- **Finalisation commune** : la logique de la route Moneris (débit de la carte-cadeau, statut payé via `paidStatusFor`, notes de commande, annulation sur refus) est extraite dans un fichier partagé, utilisé par Moneris et Stripe.
- **`POST /api/stripe/confirm`** : appelée par le navigateur après la confirmation ; vérifie auprès de Stripe que le PaymentIntent est `succeeded` et que la commande correspond, puis finalise.
- **`POST /api/stripe/webhook`** : reçoit `payment_intent.succeeded` (signature vérifiée) et finalise de la même façon, pour le cas où le client ferme l'onglet. La finalisation est idempotente : un second appel ne double ni le débit de la carte-cadeau ni les notes.
- **Création de commande** : `payment_method` / `payment_method_title` de [create-order](../../../app/api/checkout/create-order/route.ts) suivent le fournisseur.
- **Refus de carte** : message affiché dans le formulaire ; la commande est annulée comme avec Moneris (libère le code promo).

## Vérification

1. Mode test Stripe avec cartes de test : succès, refus, carte-cadeau fractionnée, commande 100 % cartes-cadeaux.
2. Webhook testé en mode test.
3. Relecture avec `/code-review` avant la fusion.
4. Vraie commande de quelques dollars une fois en ligne, puis remboursement dans Stripe.

## Laissé à l'implémenteur

Noms des fichiers partagés, structure exacte des types, détails visuels du formulaire (reprendre le style actuel du Checkout).
