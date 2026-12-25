# Évaluation de reprise sur Helcim, partie site : plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** la page de paiement et la page de réservation comprennent une vente Helcim, sans rien changer pour une vente Stripe.

**Architecture:** les règles vont dans `lib/evaluation-reprise/reservation.ts` (fonctions pures, testées). Les écrans réutilisent le moteur Helcim de NEO Continuité.

**Tech Stack:** Next.js 15, React 19, scripts de test `npx tsx`.

**Spec:** `docs/superpowers/specs/2026-12-25-evaluation-reprise-helcim-site-design.md`

## Global Constraints

- Aucun fichier de l'app NEO n'est modifié. Rien n'est poussé ni publié.
- Français, au « tu », accents corrects.
- `{ client_secret }` : même parcours qu'aujourd'hui.

## Review Focus

- Stripe laissé ouvert, puis retour sur `/reserver` : ne jamais dire « ton évaluation est payée ». (tâche 1)
- Panne pendant la vérification : ne pas dire que le paiement est introuvable. (tâche 1)
- Statut inconnu : traité comme payé, comme aujourd'hui. Le serveur refuse de toute façon une réservation non payée. (tâche 1)
- Page rechargée après une issue incertaine : le formulaire ne revient pas. (tâche 2, navigateur)
- Module Helcim injoignable : nouvel essai permis, rien de débité. (tâche 2, navigateur)

### Task 1: les règles

**Files:** Create `lib/evaluation-reprise/reservation.ts`, `scripts/test-evaluation-reprise-helcim.ts`

**Interfaces, Produces:**
- `urlReserver(sessionId: string): string`
- `ecranReserver(statut: string): 'non_payee' | 'remboursee' | 'en_attente' | 'payee'`
- `paiementIntrouvable(code: string): boolean`

- [x] Écrire le test, le voir échouer (`npx tsx scripts/test-evaluation-reprise-helcim.ts`)
- [x] Écrire les trois fonctions, voir « Tout est vert. »

### Task 2: la page de paiement

**Files:** Modify `lib/evaluation-reprise/types.ts` (`CheckoutReponse` = celui de `lib/continuite/types`), `components/evaluation-reprise/Paiement.tsx`, `lib/evaluation-reprise/mock.ts` (scénario `+dejapaye`)

- [x] Brancher `verifierFenetre`, `suiteCheckout`, `payerVente`, `EcranAttente`, `PaiementBloque` ; `pour` = `evaluation <courriel>`
- [x] Types et build

### Task 3: la page de réservation

**Files:** Modify `views/EvaluationRepriseReserver.tsx`, `lib/evaluation-reprise/mock.ts` (`mock_er_attente`, `mock_er_panne`)

- [x] `en_attente` : 5 nouvelles lectures, une toutes les 4 s, puis l'explication et « Réessayer »
- [x] Panne : titre « On n'arrive pas à vérifier ton paiement »

### Task 4: vérifier

- [x] Tous les scripts de test, types, build (`test-redirections-wp.ts` demande un fichier externe : pas lancé, sans lien avec ce lot)
- [x] Navigateur, avec un faux serveur local : Stripe, Helcim approuvé, refusé, fermé, incertain puis rechargé, déjà payé, en attente, panne
- [x] Mettre à jour `docs/evaluation-reprise-tests.md`
