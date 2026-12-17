# Boutique : paiement Stripe (remplace Moneris au besoin)

Conception : `docs/superpowers/specs/2026-12-17-stripe-remplace-moneris-design.md`.
Le client reste sur le site : le formulaire de carte Stripe s'affiche dans la page `/checkout`.

## Variables (Netlify, serveur, jamais `NEXT_PUBLIC_`)

| Variable | Rôle |
| --- | --- |
| `PAYMENT_PROVIDER` | `stripe` ou `moneris` (défaut : `moneris`). Changer la valeur puis **redéployer** (quelques minutes). |
| `STRIPE_SECRET_KEY` | Clé secrète Stripe (`sk_test_…` pour les essais, `sk_live_…` en ligne) |
| `STRIPE_WEBHOOK_SECRET` | Secret de signature du webhook (`whsec_…`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Déjà en place (`pk_test_…` / `pk_live_…`, doit être de la même famille que la clé secrète) |

## Webhook Stripe

Tableau de bord Stripe → Développeurs → Webhooks → Ajouter un point de terminaison :
- URL : `https://www.neoperformance.ca/api/stripe/webhook` (ou l'URL d'aperçu Netlify pour les essais)
- Événement : `payment_intent.succeeded`
- Copier le « secret de signature » dans `STRIPE_WEBHOOK_SECRET`.

Le webhook sert de filet : si le client ferme l'onglet après avoir payé, la commande est quand même marquée payée.

## Revenir à Moneris

Mettre `PAYMENT_PROVIDER=moneris` dans Netlify et redéployer. Le code Moneris n'a pas été retiré.

## Scénarios à tester (mode test, cartes de test Stripe)

| # | Scénario | Attendu |
| --- | --- | --- |
| 1 | Carte `4242 4242 4242 4242`, date future, CVC quelconque | Écran « Paiement réussi », commande « En cours » dans WooCommerce, note « Paiement Stripe approuvé » |
| 2 | Carte refusée `4000 0000 0000 0002` | Message d'erreur dans la page, commande « Annulée » avec note, on peut recommencer |
| 3 | 3-D Secure `4000 0025 0000 3155` | Fenêtre de validation sur le site, puis succès |
| 4 | Carte incomplète (numéro partiel) | Message dans le formulaire, **aucune commande créée** |
| 5 | Carte-cadeau partielle + carte | Montant Stripe = total − carte-cadeau ; carte-cadeau débitée une seule fois |
| 6 | Reste à payer sous 0,50 $ après carte-cadeau | Message clair, aucun paiement |
| 7 | Commande 100 % carte-cadeau | Ne passe pas par Stripe (comme avant) |
| 8 | Payer puis fermer l'onglet avant l'écran de succès | Dans les secondes qui suivent, la commande passe quand même à « En cours » (webhook) |
| 9 | Commande de cartes-cadeaux seulement | Statut « Terminée », courriel de la carte-cadeau envoyé |
| 10 | Cueillette en clinique | Même résultat qu'avec Moneris |
| 11 | `PAYMENT_PROVIDER=moneris` | La page affiche le formulaire Moneris comme avant |

Tests automatiques (sans réseau) : `npx tsx scripts/test-payment-provider.ts`, `test-payment-finalize.ts`, `test-payment-stripe-routes.ts`.

## Mise en ligne

1. Ajouter `STRIPE_SECRET_KEY` (live) et créer le webhook en mode réel, puis `STRIPE_WEBHOOK_SECRET`.
2. `PAYMENT_PROVIDER=stripe`, redéployer.
3. Faire une vraie commande de quelques dollars, vérifier dans WooCommerce, puis la rembourser dans Stripe (et passer la commande WooCommerce à « Remboursée »).
