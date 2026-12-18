# Paiement Helcim (fenêtre HelcimPay.js) : conception

## Intention
Hugues a un compte marchand Helcim activé et veut que la boutique (/checkout) encaisse par Helcim plutôt que par Stripe. Le client doit rester sur neoperformance.ca. Le paiement se fait dans la fenêtre HelcimPay.js, aux couleurs de NEO et en français.

## Objectifs
- Ajouter `helcim` comme troisième valeur de l'interrupteur `PAYMENT_PROVIDER`. `stripe` et `moneris` restent disponibles et fonctionnent comme aujourd'hui.
- Faire apparaître la fenêtre HelcimPay.js par-dessus le Checkout au clic sur « Confirmer et payer » : logo NEO, couleurs NEO, en français, sans écran de confirmation Helcim (on garde notre écran de succès).
- Faire passer la commande WooCommerce à payée une seule fois, avec le même comportement que Stripe pour les cartes-cadeaux, les notes et la protection contre le double paiement.
- Prévoir un filet de sécurité (webhook) si le client ferme l'onglet après un paiement approuvé.

## Hors objectifs
- Pas de champs de carte intégrés dans la page (Helcim.js), pour limiter la portée PCI.
- Pas de paiement bancaire (ACH), pas de Fee Saver, pas de factures Helcim envoyées au client.
- Pas de remboursement automatique depuis le site : on rembourse dans le tableau de bord Helcim.

## Anti-objectifs (échec même si « ça marche »)
- Une commande marquée payée sans transaction Helcim approuvée et vérifiée côté serveur, au bon montant et en CAD.
- Une carte-cadeau débitée deux fois, ou une commande payée deux fois.
- Le `secretToken` envoyé au navigateur. Dans l'exemple de Helcim, le navigateur le renvoie au serveur ; nous ne le ferons pas.

## Contraintes (vérifiées dans devdocs.helcim.com, déc. 2026)
- L'initialisation `POST https://api.helcim.com/v2/helcim-pay/initialize` se fait côté serveur, avec l'en-tête `api-token`. Elle reçoit le montant **en dollars** (pas en cents), `currency: 'CAD'`, `paymentType: 'purchase'`, `language: 'fr'` et `customStyling`. Elle renvoie `checkoutToken` et `secretToken`, valides 60 minutes.
- Le front charge `https://secure.helcim.app/helcim-pay/services/start.js`, puis appelle `appendHelcimPayIframe(checkoutToken, allowExit)`. La fenêtre émet des `postMessage` avec `eventName = 'helcim-pay-js-' + checkoutToken`. Le statut vaut `SUCCESS` (approuvé), `ABORTED` (refusé) ou `HIDE` (fenêtre fermée). Si l'onglet est fermé, aucun événement n'arrive.
- Pour valider la réponse, on calcule `sha256(JSON.stringify(data) + secretToken)` en hexadécimal, avec les caractères accentués échappés en `\uXXXX`, et on le compare au `hash` reçu.
- Le webhook « Card Transaction » envoie `{ id, type: 'cardTransaction' }`. Sa signature `webhook-signature: v1,<base64>` est un HMAC-SHA256 de `${webhook-id}.${webhook-timestamp}.${body}`, calculé avec le `verifierToken` décodé de base64. Helcim relance l'envoi pendant environ 10 h. Les détails s'obtiennent avec Get Card Transaction by ID.
- **L'URL du webhook ne peut pas contenir le mot « helcim ».** Les routes s'appellent donc `/api/hcm/...`.
- En production, la fenêtre ne s'affiche que sur les domaines inscrits dans la configuration d'accès API (www.neoperformance.ca). Les aperçus Netlify ne l'afficheront pas, sauf avec un compte de test développeur Helcim.
- Le site n'a pas de Content-Security-Policy : rien à ouvrir pour le script ni pour l'iframe.

## Approches considérées
1. **Fenêtre HelcimPay.js aux couleurs NEO (retenue par Hugues).** La carte est tapée chez Helcim, la portée PCI reste minimale, et c'est le produit que Helcim met de l'avant. En contrepartie, le paiement s'affiche dans une fenêtre plutôt que dans la page.
2. **Helcim.js, champs dans la page.** Le design serait entièrement le nôtre. Mais la carte transiterait par nos champs (portée PCI plus lourde), le produit est plus ancien, et le résultat arrive dans le navigateur. Écartée.
3. **Terminal virtuel.** C'est un outil du tableau de bord pour l'équipe, pas pour les clients. Écartée.

## Conception
**Interrupteur.** Dans `lib/payments/provider.ts`, `PaymentProvider` gagne la valeur `'helcim'`, et `resolveProvider` reconnaît `helcim`. `paymentMethodFor('helcim')` renvoie `{ payment_method: 'helcim', payment_method_title: 'Helcim' }`. Une valeur inconnue retombe toujours sur `moneris`, comme aujourd'hui.

**Client Helcim** (`lib/helcim/server.ts`) : il lit `HELCIM_API_TOKEN` et contient trois fonctions, `initializeCheckout(...)`, `getCardTransaction(id)` et `validateHash(data, hash, secretToken)`, toutes injectables pour les tests, comme `setStripeForTests`.

**1. `POST /api/hcm/initialize` `{ orderId }`**
- `getAuthoritativeOrder`, puis `cardAmountCents`, puis `prepareGiftCard` (on réutilise le code de Stripe).
- Appel à l'initialisation Helcim avec le montant en dollars, CAD, `fr`, `paymentMethod: 'cc'`, `confirmationScreen: false`, le style NEO et un lien vers la commande (voir « À vérifier »).
- On enregistre sur la commande WooCommerce, en méta privée, `_neo_helcim_secret`, `_neo_helcim_checkout` et `_neo_helcim_cents`.
- La route renvoie `{ checkoutToken, amountCents }` et **jamais** le `secretToken`.

**2. Front (`components/checkout/HelcimCheckout.tsx` et `views/Checkout.tsx`)**
- Même enchaînement que Stripe : on valide le formulaire, on crée la commande, puis on appelle `/api/hcm/initialize`.
- On charge `start.js` une seule fois, on ouvre la fenêtre et on écoute les messages de cette fenêtre (on filtre par `eventName` et par origine Helcim).
- **SUCCESS** : on POST `{ orderId, rawDataResponse }` à `/api/hcm/confirm`, puis on vide le panier et on affiche l'écran de succès.
- **ABORTED** : on affiche « Paiement refusé » et on laisse le client réessayer dans la fenêtre si Helcim le permet.
- **HIDE sans SUCCESS** : on POST `/api/hcm/abandon`, puis on affiche « Paiement annulé, tu peux réessayer ».

**3. `POST /api/hcm/confirm`**
- On relit la commande et sa méta `_neo_helcim_secret`, puis on valide le hash. Hash invalide : réponse 400.
- **Source de vérité :** `getCardTransaction(transactionId)` doit indiquer un statut approuvé, `type = purchase`, la devise CAD et un montant égal à `expectedCardCents(order)`. S'il manque une seule condition, on n'écrit rien et on répond 400.
- Si tout est conforme, `finalizePaidOrder({ providerLabel: 'Helcim', transactionId, detail: ', autorisation CODE' })`.
- L'appel est idempotent : on répond `{ approved: true }` si la commande est déjà payée.

**4. `POST /api/hcm/abandon` `{ orderId }`**
- Si la commande est encore en attente et qu'aucune transaction Helcim approuvée n'y est liée, on appelle `cancelOrderWithNote`. Une commande payée n'est jamais annulée.

**5. `POST /api/hcm/webhook`**
- On lit le corps brut et on vérifie le HMAC avec `HELCIM_WEBHOOK_VERIFIER_TOKEN` ; s'il est faux, on répond 401. Si le secret manque, on répond 500. On ignore les types autres que `cardTransaction`.
- On récupère la transaction par son id, puis on retrouve la commande grâce au lien commande (voir « À vérifier »).
- On attend un délai de grâce (`HELCIM_WEBHOOK_GRACE_MS ?? 6000`), puis on refait les mêmes vérifications de montant et de devise, et on appelle `finalizePaidOrder`.
- Une transaction approuvée arrivée sur une commande annulée (cas où l'abandon passe avant le paiement) est marquée payée, avec une note d'alerte pour l'équipe.
- On répond 200 sur tout événement traité ou ignoré, pour que Helcim cesse ses relances.

**Variables Netlify (contexte Production)**
- `PAYMENT_PROVIDER=helcim`
- `HELCIM_API_TOKEN`
- `HELCIM_WEBHOOK_VERIFIER_TOKEN`

**Tests (scripts `npx tsx`, même style que Stripe)**
- interrupteur `helcim` ;
- hash valide ou invalide, avec un accent dans le nom ;
- confirmation approuvée ;
- montant ou devise qui ne concordent pas : réponse 400 ;
- double confirmation, ou webhook puis confirmation : une seule écriture « payée », une seule note, un seul débit de carte-cadeau ;
- webhook à la signature invalide : réponse 401 ;
- abandon d'une commande déjà payée : aucune annulation.

## À vérifier à l'implémentation (choix du constructeur)
- **Lien entre la transaction et la commande.** Pour le webhook, la transaction doit porter le numéro de commande. Il faut vérifier si `invoiceRequest` accepte un `invoiceNumber` libre (ex. `NEO-1234`). Si ce n'est pas le cas, on garde une correspondance `checkoutToken → orderId` côté serveur, et le webhook la retrouve grâce au champ de transaction qui la porte.
- **Champs exacts de `customStyling`**, et envoi du logo (par l'API d'envoi de logo ou par le tableau de bord).
- **Valeur exacte du statut approuvé** dans Get Card Transaction (`APPROVED` ou autre), et montant renvoyé en dollars (chaîne).
- **Montant minimum Helcim**, s'il y en a un. Sinon on garde la règle actuelle des 0,50 $.

## Ce que Hugues fournit
- Dans Helcim, une configuration d'accès API, avec la case « HelcimPay » cochée et le domaine `https://www.neoperformance.ca` inscrit. Permissions : traitement des transactions et lecture des transactions. Le jeton va dans Netlify (`HELCIM_API_TOKEN`).
- Dans Helcim, Intégrations, puis Webhooks : URL `https://www.neoperformance.ca/api/hcm/webhook` et l'événement « Card Transaction ». Le jeton vérificateur va dans Netlify (`HELCIM_WEBHOOK_VERIFIER_TOKEN`).
- Le logo NEO et la couleur principale, si on ne prend pas celles du site.
- Un test réel avec une petite commande, puis un remboursement dans Helcim.
