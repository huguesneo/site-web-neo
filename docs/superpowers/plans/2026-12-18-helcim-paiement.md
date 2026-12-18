# Paiement Helcim (HelcimPay.js) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter `PAYMENT_PROVIDER=helcim` : la fenêtre HelcimPay.js aux couleurs NEO, une vérification serveur et un webhook de secours, sans toucher au comportement de Stripe ni de Moneris.

**Architecture:** Un client serveur `lib/helcim/server.ts` (initialisation, lecture de transaction, hash, signature webhook), quatre routes `/api/hcm/*` qui réutilisent `lib/payments/finalize.ts`, et un composant front qui ouvre la fenêtre et écoute ses `postMessage`. Le nom « hcm » est imposé : une URL de webhook Helcim ne peut pas contenir « helcim ».

**Tech Stack:** Next.js 15 (app router, runtime nodejs), React 19, TypeScript strict, WooCommerce REST, `fetch` natif et `node:crypto`. Aucune nouvelle dépendance.

**Spec:** `docs/superpowers/specs/2026-12-18-helcim-paiement-design.md`

## Global Constraints
- Helcim : initialisation `POST https://api.helcim.com/v2/helcim-pay/initialize`, en-tête `api-token`, montant **en dollars** (nombre, 2 décimales), `currency: 'CAD'`, `paymentType: 'purchase'`, `paymentMethod: 'cc'`, `language: 'fr'`, `confirmationScreen: false`.
- Lecture d'une transaction : `GET https://api.helcim.com/v2/card-transactions/{id}` (endpoint « Get Card Transaction by ID » ; vérifier le chemin dans devdocs à la tâche 1).
- Script front : `https://secure.helcim.app/helcim-pay/services/start.js`, appel `appendHelcimPayIframe(checkoutToken, true)`, événements `eventName === 'helcim-pay-js-' + checkoutToken`, `eventStatus` ∈ `SUCCESS | ABORTED | HIDE`.
- Hash : `sha256hex(asciiJson(data) + secretToken)`, où `asciiJson` = `JSON.stringify` avec chaque caractère > U+007E échappé en `\uXXXX` (minuscules).
- Signature webhook : en-tête `webhook-signature` = liste de `v1,<base64>` séparés par des espaces. On compare chaque signature à `base64(HMAC-SHA256(base64decode(verifierToken), `${webhook-id}.${webhook-timestamp}.${rawBody}`))` avec `timingSafeEqual`.
- Le `secretToken` ne quitte jamais le serveur. Il est stocké en méta privée sur la commande WooCommerce.
- Variables : `PAYMENT_PROVIDER`, `HELCIM_API_TOKEN`, `HELCIM_WEBHOOK_VERIFIER_TOKEN`, `HELCIM_WEBHOOK_GRACE_MS` (défaut 6000).
- Clés méta : `_neo_helcim_secret`, `_neo_helcim_checkout`, `_neo_helcim_cents`.
- Lien vers la commande : `invoiceNumber = 'NEO-' + orderId`.
- Libellé de note : `providerLabel: 'Helcim'`, `detail: ', autorisation ' + approvalCode`.
- Textes clients (tutoiement) : « Paiement refusé : vérifie ta carte ou essaie une autre carte. », « Paiement annulé. Tu peux réessayer quand tu veux. »

## Review Focus
1. **Nom avec accent** (« Hélène Côté ») dans la réponse SUCCESS : le hash doit concorder, sinon un client payé verrait une erreur. Test en tâche 1, plus le filet du webhook en tâche 3.
2. **Fenêtre fermée (HIDE) juste après un paiement approuvé** dont l'événement SUCCESS s'est perdu : l'abandon annule la commande, puis le webhook doit la remettre payée, avec une note d'alerte. Test en tâche 3.
3. **Webhook avant confirm, ou deux confirm** : une seule écriture « payée », une seule note, un seul débit de carte-cadeau. Tests en tâches 2 et 3.
4. **Transaction approuvée mais montant ou devise différents** de la commande (panier modifié dans un autre onglet) : rien n'est écrit, réponse 400 et note sur la commande. Test en tâche 2.
5. **`invoiceNumber` impossible à fixer chez Helcim** : le webhook doit ignorer proprement (réponse 200 et log), sans planter. Test en tâche 3.

---

### Task 1: Interrupteur `helcim` et client serveur Helcim

**Files:**
- Modify: `lib/payments/provider.ts`
- Create: `lib/helcim/server.ts`
- Test: `scripts/test-payment-helcim.ts`
- Modify: `scripts/test-payment-provider.ts` (ajout des cas `helcim`)

**Interfaces:**
- Produces:
  - `type PaymentProvider = 'moneris' | 'stripe' | 'helcim'`
  - `paymentMethodFor('helcim') → { payment_method: 'helcim', payment_method_title: 'Helcim' }`
  - `type HelcimTransaction = { transactionId: string; status: string; type: string; amount: string | number; currency: string; approvalCode?: string; invoiceNumber?: string }`
  - `asciiJson(value: unknown): string`
  - `validateHash(data: unknown, hash: string, secretToken: string): boolean`
  - `verifyWebhookSignature(h: { id: string | null; timestamp: string | null; signature: string | null }, rawBody: string, verifierToken: string): boolean`
  - `isApproved(tx: HelcimTransaction): boolean`, vrai si `status` vaut `APPROVED` (insensible à la casse) et `type === 'purchase'`
  - `txCents(tx: HelcimTransaction): number`, soit `Math.round(Number(tx.amount) * 100)`
  - `orderIdFromInvoice(invoiceNumber: string | undefined): string | null`, qui lit `/^NEO-(\d+)$/`
  - `invoiceFor(orderId: string | number): string`, qui renvoie `'NEO-' + orderId`
  - `type HelcimApi = { initialize(body: Record<string, unknown>): Promise<{ checkoutToken: string; secretToken: string }>; getCardTransaction(id: string): Promise<HelcimTransaction> }`
  - `getHelcim(): HelcimApi` (lit `HELCIM_API_TOKEN` au moment de l'appel et lève une erreur s'il manque) et `setHelcimForTests(api: HelcimApi | null): void`

- [ ] **Step 1 : vérifier la doc.** Lire `https://devdocs.helcim.com/reference/getcardtransaction` (chemin et nom exact du champ statut) et le schéma `invoiceRequest` / `customStyling` dans `https://devdocs.helcim.com/reference/checkout-init`. Noter dans le ledger : le chemin GET, si `invoiceRequest.invoiceNumber` est libre, et les clés de `customStyling`. Si un point contredit les Global Constraints, ajuster le plan par une `Ruling:`.
- [ ] **Step 2 : écrire les tests qui échouent** dans `scripts/test-payment-helcim.ts` (même helper `check()` que les autres scripts, `export {};` en tête) :
  - `resolveProvider('helcim') === 'helcim'`, `resolveProvider(' HELCIM ') === 'helcim'`, `resolveProvider('autre') === 'moneris'`
  - `asciiJson({ n: 'Hélène' }) === '{"n":"H\\u00e9l\\u00e8ne"}'`
  - `validateHash(data, sha256hex(asciiJson(data) + 'sec'), 'sec') === true` avec `data.cardHolderName = 'Hélène Côté'` ; même appel avec `'autre'` comme secret → `false` ; hash de mauvaise longueur → `false` sans exception
  - signature : token `Buffer.from('cle-test').toString('base64')`, signature calculée dans le test ; en-tête `'v2,xxx v1,<sig>'` → `true` ; corps modifié → `false` ; en-têtes `null` → `false`
  - `isApproved({status:'APPROVED',type:'purchase',...}) === true`, `{status:'DECLINED'}` → `false`, `{type:'refund'}` → `false`
  - `txCents({amount:'100.00'}) === 10000`, `txCents({amount: 12.3}) === 1230`
  - `orderIdFromInvoice('NEO-42') === '42'`, `orderIdFromInvoice('INV0001') === null`, `orderIdFromInvoice(undefined) === null`
- [ ] **Step 3 : lancer** `npx tsx scripts/test-payment-helcim.ts`. Attendu : échec, car le module `lib/helcim/server` est introuvable.
- [ ] **Step 4 : implémenter** `provider.ts` et `lib/helcim/server.ts`. Comparer le hash avec `timingSafeEqual` sur des buffers de même longueur, et renvoyer false si les longueurs diffèrent. `getHelcim()` envoie `accept`, `content-type` et `api-token`. Si la réponse n'est pas ok, il lève `Error('Helcim ' + status + ' ' + texte)`.
- [ ] **Step 5 : lancer** `npx tsx scripts/test-payment-helcim.ts && npx tsx scripts/test-payment-provider.ts && npx tsc --noEmit`. Attendu : tout passe.
- [ ] **Step 6 : commit** `Paiement Helcim : interrupteur et client serveur`.

### Task 2: Routes `initialize`, `confirm` et `abandon`

**Files:**
- Create: `app/api/hcm/initialize/route.ts`, `app/api/hcm/confirm/route.ts`, `app/api/hcm/abandon/route.ts`
- Modify: `app/api/checkout/provider/route.ts` (doit renvoyer `helcim`, ce que fait déjà `resolveProvider`)
- Test: `scripts/test-payment-helcim-routes.ts` (faux WooCommerce copié de `scripts/test-payment-stripe-routes.ts`, faux `HelcimApi` injecté par `setHelcimForTests`)

**Interfaces:**
- Consumes: tâche 1 ; `getAuthoritativeOrder`, `prepareGiftCard`, `finalizePaidOrder`, `expectedCardCents` et `readOrder` de `lib/payments/finalize.ts` ; `cardAmountCents` de `lib/payments/amounts.ts` ; `addOrderNote` et `cancelOrderWithNote` de `lib/order-notes.ts`.
- Produces :
  - `POST /api/hcm/initialize` `{ orderId }` → 200 `{ checkoutToken, amountCents }`. Erreurs : 400 `{ error, code }` (mêmes codes et messages que la route Stripe `payment-intent`), ou 502 si l'appel Helcim échoue.
  - `POST /api/hcm/confirm` `{ orderId, rawDataResponse: { data, hash } }` → 200 `{ approved: true }`. Erreurs : 400 `{ approved: false, error }` ou 502.
  - `POST /api/hcm/abandon` `{ orderId }` → 200 `{ cancelled: boolean }`.

- [ ] **Step 1 : écrire les tests qui échouent :**
  - `initialize` : le corps envoyé à `initialize` contient `amount: 100`, `currency: 'CAD'`, `language: 'fr'`, `confirmationScreen: false` et `invoiceRequest.invoiceNumber: 'NEO-9'`. La commande reçoit les métas `_neo_helcim_secret`, `_neo_helcim_checkout` et `_neo_helcim_cents = 10000`. La réponse JSON **ne contient pas** la chaîne du secret.
  - `initialize` avec carte-cadeau couvrant 99,70 $ → 400, code `sous_minimum`.
  - `confirm` heureux (hash valide, transaction APPROVED, 100.00, CAD) → 200, `paidPuts === 1`, une note contenant `Paiement Helcim approuvé`.
  - `confirm` rejoué → 200 `{approved:true}`, et `paidPuts` reste à 1.
  - `confirm` avec hash invalide → 400, `paidPuts === 0`.
  - `confirm` avec transaction `amount: '90.00'`, ou `currency: 'USD'` → 400, `paidPuts === 0`, et une note sur la commande.
  - `confirm` avec transaction `DECLINED` → 400, `paidPuts === 0`.
  - `abandon` sur une commande en attente → `cancelled: true` et statut `cancelled` ; sur une commande payée → `cancelled: false` et statut inchangé.
- [ ] **Step 2 : lancer** `npx tsx scripts/test-payment-helcim-routes.ts`. Attendu : échec, car les routes sont introuvables.
- [ ] **Step 3 : implémenter les trois routes** avec `runtime = 'nodejs'` et `dynamic = 'force-dynamic'`.
  - **initialize :** construire le corps avec `amount: cents / 100`, `paymentMethod: 'cc'` et `invoiceRequest` (`invoiceNumber`, une ligne « Commande NEO #id », `quantity: 1`, `price` = montant). Ajouter `customStyling` avec la couleur `neo` du `tailwind.config` si l'étape 1 de la tâche 1 a confirmé les clés ; sinon l'omettre (`Ruling:`). Écrire ensuite les métas par `PUT` WooCommerce `meta_data`.
  - **confirm :**
    1. lire la commande et la méta secret ; si elle manque, répondre 400 ;
    2. si la commande est déjà payée, répondre `{approved:true}` ;
    3. appeler `validateHash`, puis `getCardTransaction(data.transactionId)` ;
    4. vérifier `isApproved`, `currency === 'CAD'`, `txCents === expectedCardCents(order)` et, si `invoiceNumber` existe, `orderIdFromInvoice === orderId` ;
    5. appeler `finalizePaidOrder`.
  - **abandon :** si la commande est encore `pending` et non payée, appeler `cancelOrderWithNote(orderId, 'Paiement Helcim abandonné (fenêtre fermée).')`.
- [ ] **Step 4 : lancer** `npx tsx scripts/test-payment-helcim-routes.ts && npx tsc --noEmit`. Attendu : tout passe.
- [ ] **Step 5 : commit** `Paiement Helcim : routes initialize, confirm et abandon`.

### Task 3: Webhook `/api/hcm/webhook`

**Files:**
- Create: `app/api/hcm/webhook/route.ts`
- Test: ajouter une section au fichier `scripts/test-payment-helcim-routes.ts`

**Interfaces:**
- Consumes: tâches 1 et 2.
- Produces : `POST /api/hcm/webhook`, qui renvoie 401 si la signature est mauvaise, 500 si `HELCIM_WEBHOOK_VERIFIER_TOKEN` manque, et 200 sinon (événement traité ou ignoré).

- [ ] **Step 1 : écrire les tests qui échouent** (`HELCIM_WEBHOOK_GRACE_MS = '0'`) :
  - signature invalide → 401 ;
  - `type: 'terminalCancel'` → 200, rien n'est écrit ;
  - transaction approuvée avec `invoiceNumber: 'NEO-9'` → 200, `paidPuts === 1` ;
  - webhook puis confirm → `paidPuts === 1`, une seule note « approuvé » et `giftDebits` ≤ 1 ;
  - commande `cancelled`, puis webhook approuvé → statut payé, et une note contenant `ALERTE` ;
  - `invoiceNumber: 'INV0001'` → 200, rien n'est écrit ;
  - montant différent → 200, rien n'est payé, une note d'alerte.
- [ ] **Step 2 : lancer les tests.** Attendu : les nouveaux cas échouent.
- [ ] **Step 3 : implémenter le webhook :**
  1. lire le corps avec `req.text()`, puis vérifier la signature avec les en-têtes `webhook-id`, `webhook-timestamp` et `webhook-signature` ; il n'y a pas de contrôle d'âge, car les rejeux sont idempotents (`Ruling:` déjà prise) ;
  2. appeler `getCardTransaction(id)`, puis `orderIdFromInvoice` ;
  3. attendre le délai de grâce, puis appeler `readOrder` ;
  4. faire les mêmes vérifications que dans confirm ;
  5. si la commande était `cancelled`, ajouter la note « ALERTE : paiement Helcim approuvé reçu sur une commande annulée, vérifier le stock. » avant `finalizePaidOrder`.

  Toute erreur après la signature est loguée, et la route répond 500 pour que Helcim relance.
- [ ] **Step 4 : lancer** `npx tsx scripts/test-payment-helcim-routes.ts && npx tsc --noEmit`. Attendu : tout passe.
- [ ] **Step 5 : commit** `Paiement Helcim : webhook de secours`.

### Task 4: Fenêtre au Checkout, doc et variables

**Files:**
- Create: `components/checkout/HelcimCheckout.tsx`
- Modify: `views/Checkout.tsx` (type `provider`, nom affiché, branche paiement, zone carte)
- Modify: `.env.example`
- Create: `docs/helcim-boutique-tests.md`

**Interfaces:**
- Consumes: routes de la tâche 2.
- Produces : `export async function payWithHelcim(args: { orderId: string | number }): Promise<{ approved: true } | { approved: false; error: string }>`

- [ ] **Step 1 : implémenter `payWithHelcim`.**
  1. Charger `start.js` une seule fois (balise `<script>` injectée, promesse mise en cache).
  2. Appeler `POST /api/hcm/initialize`, puis `window.appendHelcimPayIframe(checkoutToken, true)`.
  3. Écouter `message` et filtrer sur `event.data?.eventName === 'helcim-pay-js-' + checkoutToken`.
  4. **SUCCESS :** parser `eventMessage` (chaîne JSON) et en prendre `data` (`{ data, hash }`). POST `/api/hcm/confirm`, retirer l'iframe `#helcimPayIframe` et l'écouteur, puis résoudre avec le résultat.
  5. **ABORTED :** retenir le message et continuer d'écouter, car le client peut réessayer dans la fenêtre.
  6. **HIDE :** s'il n'y a pas eu de SUCCESS, POST `/api/hcm/abandon` et résoudre `{ approved: false, error }`. Le message est « Paiement refusé : vérifie ta carte ou essaie une autre carte. » si un ABORTED a eu lieu, sinon « Paiement annulé. Tu peux réessayer quand tu veux. ».
- [ ] **Step 2 : brancher `views/Checkout.tsx`.**
  - `provider` accepte `'helcim'` et `providerName` vaut `'Helcim'`.
  - Il n'y a pas de champs de carte. La zone carte affiche « Le paiement s'ouvrira dans une fenêtre sécurisée Helcim. »
  - On saute la vérification `HT_PROFILE_ID` et le `validate()` de Stripe.
  - Après la création de la commande : `payWithHelcim({ orderId })`. En cas de succès, on fait comme pour Stripe (vider le panier, écran de succès). En cas d'échec, on affiche l'erreur et on laisse le bouton actif.
- [ ] **Step 3 : vérifier les types et la non-régression.** Lancer `npx tsc --noEmit && npx tsx scripts/test-payment-provider.ts && npx tsx scripts/test-payment-finalize.ts && npx tsx scripts/test-payment-stripe-routes.ts && npx tsx scripts/test-payment-helcim.ts && npx tsx scripts/test-payment-helcim-routes.ts`. Attendu : tout passe.
- [ ] **Step 4 : documentation.**
  - Ajouter `HELCIM_API_TOKEN=`, `HELCIM_WEBHOOK_VERIFIER_TOKEN=` à `.env.example`, et la valeur `helcim` dans le commentaire de `PAYMENT_PROVIDER`.
  - Écrire `docs/helcim-boutique-tests.md` : réglages Helcim (configuration API, domaines, webhook), variables Netlify, une grille de 8 scénarios (succès, refus, fermeture, carte-cadeau partielle, carte-cadeau sous le minimum, onglet fermé après paiement, double clic, retour à Stripe), puis remboursement.
- [ ] **Step 5 : commit** `Paiement Helcim : fenêtre au Checkout et documentation`.
