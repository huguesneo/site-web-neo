# Boutique : paiement Helcim (HelcimPay.js)

L'interrupteur `PAYMENT_PROVIDER` choisit le fournisseur : `helcim`, `stripe` ou `moneris` (défaut). Pour revenir en arrière, il suffit de remettre l'ancienne valeur dans Netlify et de redéployer.

## Réglages Helcim

1. **Jeton d'API**
   - Chemin : All Tools, Integrations, API Access Configurations, New API Access.
   - Nom : « Site NEO boutique ».
   - Cocher la case de l'intégration checkout (HelcimPay.js), avec les URL `https://www.neoperformance.ca` et `https://neoperformance.ca`.
   - Accès : General « Read », Settings « No access », Transaction Processing « Positive Transaction ».
   - Le jeton va dans Netlify sous `HELCIM_API_TOKEN` (contexte Production).
2. **Webhook**, une fois le code en ligne
   - Chemin : All Tools, Integrations, Webhooks, puis Webhooks ON.
   - Deliver URL : `https://www.neoperformance.ca/api/hcm/webhook`. L'URL ne peut pas contenir « helcim ».
   - Événement : « Card Transaction » seulement.
   - Le verifier token va dans Netlify sous `HELCIM_WEBHOOK_VERIFIER_TOKEN`.
3. **Logo** : le téléverser dans les réglages HelcimPay. La couleur NEO (`00BBB1`) et le français sont envoyés par le site.

La fenêtre ne s'affiche que sur les domaines inscrits à l'étape 1. Elle ne s'affiche pas sur les aperçus Netlify, sauf avec un compte de test développeur Helcim.

## Fonctionnement

1. **Préparation.** Au clic sur « Confirmer et payer », le site crée la commande WooCommerce. `/api/hcm/initialize` ouvre ensuite une session Helcim avec le montant relu dans WooCommerce (total moins la carte-cadeau) et une facture `NEO-<n° de commande>`. Le `secretToken` reste en méta privée sur la commande.
2. **Paiement.** La fenêtre Helcim s'ouvre par-dessus la page.
3. **Confirmation.** Si le paiement est approuvé, `/api/hcm/confirm` vérifie le hash, relit la transaction chez Helcim (approuvée, CAD, bon montant, bonne facture), puis marque la commande payée et ajoute la note « Paiement Helcim approuvé ».
4. **Fenêtre fermée sans payer.** `/api/hcm/abandon` annule la commande encore en attente, ce qui libère le code promo.
5. **Webhook.** Il reçoit toutes les transactions du compte (y compris celles de la clinique) et ne traite que les ventes approuvées `NEO-…`. Si le client a fermé l'onglet, il marque la commande payée. Si la commande avait été annulée, il ajoute une note « ALERTE » : vérifier le stock.

## Grille de tests (production, petite commande)

| # | Scénario | Attendu |
|---|----------|---------|
| 1 | Paiement approuvé | Écran de succès, commande « En cours » ou « Terminée », note « Paiement Helcim approuvé : X $ — paiement N, autorisation … » |
| 2 | Carte refusée, puis fermeture de la fenêtre | Message « Paiement refusé… », commande annulée |
| 3 | Fenêtre fermée sans payer | Message « Paiement annulé… », commande annulée, nouvel essai possible |
| 4 | Carte-cadeau partielle | Montant Helcim = total moins la carte-cadeau, carte-cadeau débitée une seule fois |
| 5 | Carte-cadeau laissant moins de 0,50 $ | Message demandant d'ajuster la carte-cadeau, aucune fenêtre |
| 6 | Onglet fermé juste après « Process Payment » | Commande payée par le webhook en quelques secondes |
| 7 | Double clic sur « Confirmer et payer » | Une seule commande payée |
| 8 | `PAYMENT_PROVIDER=stripe` puis redéploiement | Retour au formulaire Stripe |

Après les tests : rembourser dans Helcim, puis passer la commande WooCommerce à « Remboursée ».

## Tests automatisés

```bash
npx tsx scripts/test-payment-helcim.ts
npx tsx scripts/test-payment-helcim-routes.ts
```
