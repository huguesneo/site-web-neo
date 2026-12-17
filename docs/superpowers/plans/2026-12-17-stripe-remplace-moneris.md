# Stripe en remplacement de Moneris (interrupteur) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La boutique (`/checkout`) encaisse par Stripe, sur notre site, avec un interrupteur `PAYMENT_PROVIDER` (`moneris` | `stripe`) pour revenir à Moneris sans changer le code.

**Architecture:** La logique de fin de paiement de la route Moneris (carte-cadeau, statut payé, notes, annulation) est extraite dans un module partagé. Trois routes Stripe (`payment-intent`, `confirm`, `webhook`) l'utilisent. Le Checkout affiche le Payment Element de Stripe en mode « intention différée » (le formulaire apparaît avant que la commande existe), ou l'iframe Moneris selon le fournisseur.

**Tech Stack:** Next.js 15 (routes `app/api`, runtime nodejs), React 19, WooCommerce REST, `stripe` (SDK serveur, à ajouter), `@stripe/stripe-js` et `@stripe/react-stripe-js` (déjà installés), scripts de test `npx tsx scripts/test-*.ts` (style de [scripts/test-pickup.ts](../../../scripts/test-pickup.ts), sans framework).

**Spec:** [docs/superpowers/specs/2026-12-17-stripe-remplace-moneris-design.md](../specs/2026-12-17-stripe-remplace-moneris-design.md)

## Global Constraints

- Aucun montant ne vient du navigateur : toujours relu depuis WooCommerce, moins la carte-cadeau. Devise `CAD`.
- Le client reste sur notre site : `confirmPayment` avec `redirect: 'if_required'`, aucune redirection vers une page Stripe.
- `PAYMENT_PROVIDER` vaut `moneris` par défaut (valeur absente ou inconnue = `moneris`). Le code Moneris reste utilisable tel quel.
- Variables serveur (Netlify, jamais `NEXT_PUBLIC_`) : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENT_PROVIDER`. Le client utilise `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (déjà définie).
- Le webhook est `POST https://www.neoperformance.ca/api/stripe/webhook`, événement `payment_intent.succeeded`, signature vérifiée.
- Textes en français, ton « tu » du site, jamais de tirets cadratins. Messages d'erreur sans jargon.
- Statut payé via `paidStatusFor` (`completed` pour les commandes de cartes-cadeaux seulement). Le débit de carte-cadeau reste idempotent (`GC_META_DEBITED`).
- Commits : seulement quand Hugues les autorise. Chaque tâche finit par un « point de commit » à proposer.

## Review Focus

- Double finalisation (route `confirm` et webhook pour le même paiement) : un seul débit de carte-cadeau, une seule note « payé » → test dans la tâche 2.
- Client qui ferme l'onglet après avoir payé : le webhook marque la commande payée → test dans la tâche 3.
- Carte refusée : la commande et l'intention de paiement sont annulées, le code promo est libéré, le client peut recommencer → test dans la tâche 3.
- Reste à payer sous 0,50 $ après carte-cadeau (minimum Stripe en CAD) : message clair avant toute création de paiement → test dans la tâche 1.
- Webhook mal signé ou intention d'un autre site/produit (sans `orderId` en métadonnée) : refusé (400) ou ignoré (200), jamais d'effet sur une commande → test dans la tâche 3.

## Structure des fichiers

| Fichier | Rôle |
| --- | --- |
| `lib/payments/provider.ts` (créer) | `resolveProvider`, type `PaymentProvider` |
| `lib/payments/amounts.ts` (créer) | calcul du montant à encaisser par carte, minimum Stripe |
| `lib/payments/finalize.ts` (créer) | lecture autoritative de la commande, préparation carte-cadeau, finalisation payée (partagé Moneris/Stripe) |
| `lib/stripe/server.ts` (créer) | client Stripe serveur |
| `app/api/checkout/provider/route.ts` (créer) | `GET` : renvoie le fournisseur actif |
| `app/api/stripe/payment-intent/route.ts` (créer) | crée l'intention de paiement |
| `app/api/stripe/confirm/route.ts` (créer) | finalise ou annule après la tentative du navigateur |
| `app/api/stripe/webhook/route.ts` (créer) | filet de sécurité `payment_intent.succeeded` |
| `app/api/moneris/payment/route.ts` (modifier) | utilise `lib/payments/finalize.ts`, comportement inchangé |
| `app/api/checkout/create-order/route.ts` (modifier, lignes 579-580) | `payment_method` selon le fournisseur |
| `components/checkout/StripeCardForm.tsx` (créer) | Payment Element en intention différée |
| `views/Checkout.tsx` (modifier) | bascule Moneris / Stripe |
| `scripts/test-payment-*.ts` (créer) | tests |
| `docs/stripe-boutique-tests.md` (créer) | configuration et scénarios de test |

---

### Task 1: Interrupteur et montants

**Files:**
- Create: `lib/payments/provider.ts`, `lib/payments/amounts.ts`, `app/api/checkout/provider/route.ts`
- Test: `scripts/test-payment-provider.ts`

**Interfaces:**
- Produces:
  - `type PaymentProvider = 'moneris' | 'stripe'`
  - `resolveProvider(raw: string | undefined): PaymentProvider` (insensible à la casse et aux espaces ; tout sauf `stripe` donne `moneris`)
  - `STRIPE_MIN_CENTS = 50`
  - `cardAmountCents(totalCents: number, giftCardCents: number): { cents: number } | { error: 'couvert_par_carte_cadeau' | 'sous_minimum' }` : `cents = totalCents − giftCardCents` ; `couvert_par_carte_cadeau` si `cents <= 0` ; `sous_minimum` si `0 < cents < STRIPE_MIN_CENTS`
  - `GET /api/checkout/provider` → `{ provider: PaymentProvider }`, en-tête `Cache-Control: no-store`

- [ ] **Step 1: Écrire le test** `scripts/test-payment-provider.ts` : `resolveProvider('stripe')`, `' Stripe '`, `'STRIPE'` → `stripe` ; `undefined`, `''`, `'moneris'`, `'paypal'` → `moneris`. `cardAmountCents(10000, 0)` → `{ cents: 10000 }` ; `(10000, 4000)` → `{ cents: 6000 }` ; `(10000, 10000)` et `(10000, 10100)` → `couvert_par_carte_cadeau` ; `(10000, 9970)` → `sous_minimum` ; `(10000, 9950)` → `{ cents: 50 }`.
- [ ] **Step 2: Lancer** `npx tsx scripts/test-payment-provider.ts`. Attendu : échec (module absent).
- [ ] **Step 3: Implémenter** `provider.ts` et `amounts.ts` avec les signatures ci-dessus, puis la route `GET` qui lit `process.env.PAYMENT_PROVIDER` à chaque requête (`export const dynamic = 'force-dynamic'`).
- [ ] **Step 4: Relancer** le test. Attendu : toutes les lignes `✓`, code de sortie 0.
- [ ] **Step 5: Point de commit** : `git add lib/payments app/api/checkout/provider scripts/test-payment-provider.ts`, message « Paiement : interrupteur Moneris/Stripe et calcul du montant ».

---

### Task 2: Finalisation partagée (extraction de la route Moneris)

**Files:**
- Create: `lib/payments/finalize.ts`
- Modify: `app/api/moneris/payment/route.ts`
- Test: `scripts/test-payment-finalize.ts`

**Interfaces:**
- Consumes: `readGiftCardMeta`, `fetchGiftCardByNumber`, `adjustGiftCardBalance`, `GC_META_DEBITED` (`lib/gift-card.ts`) ; `addOrderNote`, `cancelOrderWithNote` (`lib/order-notes.ts`) ; `paidStatusFor` (`lib/paid-status.ts`) ; `cardAmountCents` (tâche 1).
- Produces (déplacés tels quels depuis la route Moneris, mêmes messages d'erreur) :
  - `type WcOrder = Record<string, unknown>`
  - `getAuthoritativeOrder(orderId: string | number): Promise<{ amountCents: number; order: WcOrder }>` : lance une `Error` si introuvable, déjà payée ou total invalide
  - `prepareGiftCard(orderId: string | number, order: WcOrder, amountCents: number): Promise<{ ok: true; amountCents: number; gc: ReturnType<typeof readGiftCardMeta> } | { ok: false; status: number; error: string }>` : retranche la carte-cadeau, refuse si tout est couvert (400), revérifie le solde (502 si injoignable, 402 + annulation si insuffisant)
  - `finalizePaidOrder(args: { orderId: string | number; order: WcOrder; gc: ReturnType<typeof readGiftCardMeta>; transactionId: string; providerLabel: 'Moneris' | 'Stripe'; amountCents: number; detail?: string }): Promise<{ alreadyPaid: boolean }>` : relit la commande ; si déjà payée, retourne `{ alreadyPaid: true }` sans rien écrire ; sinon débite la carte-cadeau si pas encore débitée, marque payée (2 essais, note d'alerte si échec), ajoute la note « Paiement {providerLabel} approuvé : … »

- [ ] **Step 1: Écrire le test** `scripts/test-payment-finalize.ts` avec `globalThis.fetch` remplacé par un faux serveur WooCommerce en mémoire (une commande `processing`/`pending`, un journal des appels). Cas : (a) commande `pending` sans carte-cadeau → un seul `PUT` payé + une note ; (b) deux appels consécutifs de `finalizePaidOrder` sur la même commande → le second retourne `alreadyPaid: true`, toujours un seul `PUT` payé et une seule note ; (c) carte-cadeau non débitée → exactement un appel `adjustGiftCardBalance` après deux appels ; (d) `getAuthoritativeOrder` rejette une commande déjà `processing`.
- [ ] **Step 2: Lancer** `npx tsx scripts/test-payment-finalize.ts`. Attendu : échec (module absent).
- [ ] **Step 3: Implémenter** `lib/payments/finalize.ts` en déplaçant le code existant de [route.ts](../../../app/api/moneris/payment/route.ts) (`getAuthoritativeOrder`, la section carte-cadeau, `markOrderPaid`, le débit et les notes). La garde « déjà payée » de `finalizePaidOrder` relit la commande juste avant d'écrire.
- [ ] **Step 4: Modifier la route Moneris** pour appeler ces fonctions. Le corps de requête, les réponses JSON, les codes HTTP et les notes de commande restent identiques (c'est un déplacement, pas un changement de comportement). Les helpers `wc()` et `customerReferenceFor` restent là où ils servent encore.
- [ ] **Step 5: Relancer** le test, puis `npx tsc --noEmit` et `npm run build`. Attendu : tout passe.
- [ ] **Step 6: Point de commit** : `git add lib/payments app/api/moneris scripts/test-payment-finalize.ts`, message « Paiement : logique de fin de paiement partagée ».

---

### Task 3: Routes serveur Stripe

**Files:**
- Create: `lib/stripe/server.ts`, `app/api/stripe/payment-intent/route.ts`, `app/api/stripe/confirm/route.ts`, `app/api/stripe/webhook/route.ts`
- Modify: `package.json` (ajouter la dépendance `stripe`, via `npm install stripe`)
- Test: `scripts/test-payment-stripe-routes.ts`

**Interfaces:**
- Consumes: tâches 1 et 2.
- Produces:
  - `getStripe(): Stripe` (lance si `STRIPE_SECRET_KEY` absente)
  - `POST /api/stripe/payment-intent` : corps `{ orderId, customer?: { email?: string } }` → `{ clientSecret: string; paymentIntentId: string; amountCents: number }` ou `{ error }` (400 `sous_minimum` avec message « Il reste moins de 0,50 $ à payer par carte : retire un peu de ta carte-cadeau ou ajoute un article. », 502 si Stripe échoue). Intention : `currency: 'cad'`, `automatic_payment_methods: { enabled: true }`, `metadata: { orderId, site: 'neoperformance.ca-boutique' }`, `receipt_email` si fourni, `description: 'Commande NEO #<id>'`, clé d'idempotence `order-<id>-<amountCents>`.
  - `POST /api/stripe/confirm` : corps `{ orderId, paymentIntentId }`. Récupère l'intention chez Stripe et vérifie `metadata.orderId`, le montant attendu et la devise. `succeeded` → `finalizePaidOrder` → `{ approved: true }`. `requires_payment_method` avec `last_payment_error` → annule l'intention, `cancelOrderWithNote` (note « Paiement Stripe refusé … »), `{ approved: false, error }` en 402. `processing` → `{ approved: false, pending: true }` en 202, commande laissée en attente avec une note.
  - `POST /api/stripe/webhook` : lit le corps brut, `stripe.webhooks.constructEvent` avec `STRIPE_WEBHOOK_SECRET` ; signature invalide → 400. Pour `payment_intent.succeeded` : ignore (200) si pas de `metadata.orderId` ou `metadata.site` différent ; sinon attend `WEBHOOK_GRACE_MS = 6000` puis relit la commande et appelle `finalizePaidOrder` (donc sans effet si la route `confirm` est déjà passée). Autres événements : 200 sans action.

- [ ] **Step 1: Écrire le test** `scripts/test-payment-stripe-routes.ts` : instancier les handlers (`POST` exportés) avec `Request` natifs, `fetch` WooCommerce simulé comme à la tâche 2 et un faux client Stripe injecté par `getStripe` (rendre le module remplaçable, par exemple via une variable exportée `stripeOverride`). Assertions : (a) `payment-intent` avec un reste de 30 ¢ → 400 `sous_minimum`, aucun appel Stripe ; (b) `confirm` avec intention `succeeded` → commande payée une fois ; (c) `confirm` avec intention d'une autre commande (métadonnée différente) → 400 sans écriture ; (d) `confirm` avec refus de carte → intention annulée, commande `cancelled`, note ajoutée ; (e) webhook mal signé (en-tête falsifié, via `stripe.webhooks.generateTestHeaderString` pour le cas valide) → 400 ; (f) webhook valide sans `orderId` → 200, aucune écriture ; (g) webhook valide pour une commande non payée → payée une fois, puis `confirm` sur la même commande → `alreadyPaid`, toujours un seul `PUT` payé.
- [ ] **Step 2: Lancer** `npx tsx scripts/test-payment-stripe-routes.ts`. Attendu : échec.
- [ ] **Step 3: Installer** `stripe` (`npm install stripe`) et **implémenter** les quatre fichiers. `export const runtime = 'nodejs'`, comme la route Moneris. Le webhook doit lire `await req.text()` (corps brut) avant toute analyse JSON.
- [ ] **Step 4: Relancer** le test, puis `npx tsc --noEmit`. Attendu : tout passe.
- [ ] **Step 5: Point de commit** : `git add lib/stripe app/api/stripe package.json package-lock.json scripts/test-payment-stripe-routes.ts`, message « Paiement : routes Stripe (intention, confirmation, webhook) ».

---

### Task 4: Mode de paiement de la commande

**Files:**
- Modify: `app/api/checkout/create-order/route.ts:579-580` (et les notes aux lignes ~675 et ~715 qui nomment Moneris)
- Test: `scripts/test-payment-provider.ts` (ajouter des cas)

**Interfaces:**
- Consumes: `resolveProvider` (tâche 1).
- Produces: `paymentMethodFor(provider: PaymentProvider): { payment_method: string; payment_method_title: string }` dans `lib/payments/provider.ts` : `moneris` → `{ 'moneris', 'Moneris' }`, `stripe` → `{ 'stripe', 'Stripe' }`.

- [ ] **Step 1: Ajouter au test** les deux cas de `paymentMethodFor`. Lancer : échec.
- [ ] **Step 2: Implémenter** `paymentMethodFor`, l'utiliser dans `create-order` (`...paymentMethodFor(resolveProvider(process.env.PAYMENT_PROVIDER))` à la place des deux champs fixes) et remplacer « Moneris » par le nom du fournisseur dans la note de carte-cadeau.
- [ ] **Step 3: Relancer** le test et `npx tsc --noEmit`. Attendu : passe.
- [ ] **Step 4: Point de commit** : message « Paiement : mode de paiement de la commande selon le fournisseur ».

---

### Task 5: Checkout (formulaire Stripe sur la page)

**Files:**
- Create: `components/checkout/StripeCardForm.tsx`
- Modify: `views/Checkout.tsx`

**Interfaces:**
- Consumes: `GET /api/checkout/provider`, `POST /api/stripe/payment-intent`, `POST /api/stripe/confirm`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.
- Produces: `StripeCardForm` : composant `forwardRef` exposant `{ pay(args: { orderId: number; customer: { firstName: string; lastName: string; email: string; phone: string }; amountCents: number }): Promise<{ approved: true } | { approved: false; error: string }> ; validate(): Promise<string | null> }`. Props : `{ estimatedCents: number }`. Interne : `Elements` en intention différée (`mode: 'payment'`, `currency: 'cad'`, `amount: estimatedCents`, `locale: 'fr-CA'`), un seul `loadStripe` pour la session (comme `components/continuite/CheckoutIntegre.tsx`), `PaymentElement` avec le style du site.

- [ ] **Step 1: Composant** `StripeCardForm`. `validate()` appelle `elements.submit()` et retourne le message d'erreur ou `null`. `pay()` : `elements.update({ amount: amountCents })`, `POST /api/stripe/payment-intent`, `stripe.confirmPayment({ elements, clientSecret, redirect: 'if_required', confirmParams: { payment_method_data: { billing_details: { name, email, phone } } } })`, puis `POST /api/stripe/confirm`. Refus de carte → `{ approved: false, error }` avec le message de Stripe (`error.message`, déjà en français avec `locale: 'fr-CA'`).
- [ ] **Step 2: Checkout.tsx.** Au chargement, `fetch('/api/checkout/provider')` (repli `moneris` si l'appel échoue, sans bloquer la page). Quand le fournisseur est `stripe` : afficher `StripeCardForm` à la place de l'iframe Moneris (garder le même cadre « Paiement par carte » et la logique `cardFormNeeded`) ; dans `handleSubmit`, appeler `validate()` AVANT `create-order` (une carte incomplète ne crée aucune commande), puis après la création de la commande appeler `pay()` à la place du `postMessage('tokenize')`, et réutiliser l'écran de succès existant. Ne pas écouter les messages Moneris et ne pas exiger `HT_PROFILE_ID` quand le fournisseur est `stripe`. Les textes « Moneris sécurisé » (lignes ~305, 571, 575, 789) suivent le fournisseur : « Stripe sécurisé », « formulaire sécurisé Stripe ». Les erreurs affichent le message dans le bloc d'erreur existant.
- [ ] **Step 3: Vérifier** `npx tsc --noEmit` et `npm run build`. Attendu : passent.
- [ ] **Step 4: Vérifier à l'écran** (dev server, `PAYMENT_PROVIDER=stripe`, clés Stripe de test dans `.env.local`) : le formulaire Stripe s'affiche, une carte incomplète affiche l'erreur sans créer de commande, la commande de test `4242 4242 4242 4242` aboutit à l'écran de succès sans quitter la page. Avec `PAYMENT_PROVIDER=moneris`, la page est identique à l'actuelle.
- [ ] **Step 5: Point de commit** : message « Paiement : formulaire Stripe dans le Checkout ».

---

### Task 6: Configuration, documentation et essais en mode test

**Files:**
- Create: `docs/stripe-boutique-tests.md`
- Modify: `netlify.toml` (aucune clé à ajouter : les nouvelles variables sont serveur ; confirmer par `npm run build`)

- [ ] **Step 1: Documenter** dans `docs/stripe-boutique-tests.md` : les variables (`PAYMENT_PROVIDER`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`), la création du webhook côté Stripe (URL, événement `payment_intent.succeeded`), comment basculer (changer `PAYMENT_PROVIDER` puis redéployer, quelques minutes), le retour à Moneris, et la grille de scénarios : carte réussie `4242 4242 4242 4242`, refus `4000 0000 0000 0002`, 3-D Secure `4000 0025 0000 3155`, carte-cadeau partielle, reste sous 0,50 $, commande 100 % carte-cadeau (ne passe pas par Stripe), fermeture de l'onglet après paiement (webhook), cueillette en clinique.
- [ ] **Step 2: Essais en mode test** (avec Hugues : clés de test Stripe, `stripe listen` ou webhook de test) : dérouler la grille ci-dessus et noter les résultats dans le document.
- [ ] **Step 3: Relecture** : lancer `/code-review high` sur la branche, corriger ce qui est réel.
- [ ] **Step 4: Mise en ligne** (avec Hugues) : ajouter les variables dans Netlify, créer le webhook en mode réel, mettre `PAYMENT_PROVIDER=stripe`, redéployer, faire une vraie commande de quelques dollars, la rembourser dans Stripe.
- [ ] **Step 5: Point de commit** : message « Paiement : documentation et essais Stripe ».
