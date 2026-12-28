# Léo sur Helcim (lot 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** vendre et débiter Léo (mensuel, annuel) par Helcim, réglage fermé, sans rien changer pour Stripe.

**Architecture:** on prolonge le moteur Helcim de NEO Continuité avec une branche `leo`. L'effet d'un paiement Léo (entente chaînée) est sorti de `stripe-webhook` dans un module partagé, appelé par les deux chemins.

**Tech Stack:** Supabase edge functions (Deno), vitest ; site Next.js 15, tests `tsx scripts/test-*.ts`.

**Spec:** `docs/superpowers/specs/2026-12-28-leo-helcim-lot-4-design.md` et la section 13 de `2026-12-22-continuite-helcim-design.md`.

## Global Constraints

- Dépôt app : `/Users/huguesneo/NEO/dev/app-neo-officiel/.claude/worktrees/helcim-lot-4` (tâches 0, A) et `…/helcim-lot-4-vente` (tâche B). Site : ce worktree (tâche C).
- Commits locaux seulement. JAMAIS de push, PR, fusion, déploiement, migration, ni écriture en base, dans Make ou GHL. Ne pas utiliser le `.env`.
- Ne pas toucher aux numéros de version ni à `services/healthService.ts`. Ne pas utiliser `git stash`.
- Une règle métier n'existe qu'à UN endroit : appeler l'existant, ne pas recopier.
- Une journée est une date civile (`todayMontreal()`, `d.aujourdhui`), jamais `toISOString()`.
- La réponse et les écritures de `stripe-webhook` pour Léo restent identiques octet pour octet.
- Textes : français, tutoiement, mots simples, accents, aucun tiret cadratin.
- Une panne lève AVANT `appliquee_le` ; tout se rejoue sans doublon.
- Prix : 2999 cents (34,48 $ taxes comprises), 27999 cents (321,92 $).

## Review Focus

1. Paiement Léo coupé après l'entente et rejoué : une seule entente, accès non doublé (A).
2. NEO Continuité devient active entre l'ouverture de la fenêtre et le paiement : à rembourser, aucun abonnement (A).
3. Deux clics sur « 50 % », ou nouvel abonnement Léo après l'avoir déjà pris : une seule fois (B).
4. Page d'annulation de Léo : aucun retour vers l'app, donc aucune boucle (C).
5. `leo-offre` lent ou en panne : la page vend quand même par GHL (C).

---

### Task 0 : Interfaces communes (fait par le coordonnateur)

**Files:** Create `_shared/leoPrix.ts`, `_shared/leoPrix.test.ts` ; Modify `_shared/helcimVente.ts`.

**Produces:**
```ts
export type FormuleLeo = 'mensuel' | 'annuel';
export interface PrixLeo { formule: FormuleLeo; cents: number; intervalleMois: 1 | 12; nom: string; priceIdStripe: string }
export const PRIX_LEO: Readonly<Record<FormuleLeo, PrixLeo>>;
export const lireFormuleLeo: (x: unknown) => PrixLeo | null;
export const prixLeoVendu: (metadata: Record<string, string>) => PrixLeo | null; // lu dans metadata.formule
```
`choisirPourVente`, `ouvrirSession`, `vendreChezHelcim` acceptent `'leo'` ; préfixe de facture `LEO`.

Métadonnées d'une vente Léo : `{ type: 'leo', formule: 'mensuel' | 'annuel' }`, plus `prix_cents`, `prix_nom`, `intervalle_mois` ajoutées par `vendreChezHelcim`.

### Task A : L'argent et l'accès

**Files:** Create `_shared/leoPaiement.ts`, `_shared/leoPaiement.test.ts`, `_shared/leoHelcim.test.ts` ; Modify `stripe-webhook/index.ts`, `_shared/helcimConfirmation.ts`, `_shared/helcimPaiement.ts`, leurs tests, et si nécessaire `helcimPassage*.ts`, `helcimRattrapage.ts`, `helcimDebit.ts`, `continuiteReconciliation.ts`, `alerteDoubleAbonnement.ts`.

**Produces:**
```ts
/** Lignes `client_engagements` à insérer. PUR. Appelé par stripe-webhook et par enregistrerPaiementLeo. */
export function planEntentes(a: { clientId: string; aujourdhui: string; debut: string; precedente: string | null; source: 'stripe' | 'helcim';
  lignes: { kind: string; grantsLeo: boolean; leoMonths: number | null; meetingsIncluded: number; interval: string | null; nom: string; montant: number | null }[] }):
  { label: string; leoExpiresOn: string | null; row: Record<string, unknown> }[];
/** Trace puis entente (id = echeanceId). Rejouable. LÈVE si la base ne répond pas. */
export async function enregistrerPaiementLeo(db: any, a: { echeanceId: string; serie: string; invoiceId: string; clientId: string; formule: PrixLeo;
  paidOn: string; aujourdhui: string; montants: { avantTaxes: number; tps: number; tvq: number; nonClassee: number; total: number; devise: string }; exporter: boolean }):
  Promise<{ paymentId: string; ententeId: string; leoExpiresOn: string | null; note: string }>;
/** Léo OU NEO Continuité vivant, Stripe ou Helcim ; l'id public, sinon null. `sauf` : l'abonnement en cours de création. */
export async function abonnementLeoOuContinuiteVivant(db: any, clientId: string, aujourdhui: string, sauf?: string): Promise<string | null>;
```

- [ ] Tests qui échouent, puis code, pour : 1 mois et 12 mois ; chaînage sur un accès encore valide ; rejeu à chaque étape (une trace, une entente) ; montant après rabais ; `source_payment_id` absent ; vente de test non exportée.
- [ ] `stripe-webhook` appelle `planEntentes` ; `stripeLeoNonRegression.test.ts` et `leoProduction.test.ts` passent SANS modification.
- [ ] `terminerSession` finit une vente `leo` : abonnement `produit 'leo'`, palier/durée nuls, sans `engagement_fin`, échéance 0 payée, accès, échéance suivante à +1 ou +12 mois. Déjà vivant : à rembourser, avec un texte qui nomme Léo.
- [ ] `appliquerPaiement` : renouvellement mensuel et annuel, reprise après suspension, message Slack une fois par échéance.
- [ ] Passage du matin complet pour Léo avec `mondeHelcim` : débit, refus 0/3/6, suspension, nouvelle carte, reprise, fermeture à 30 jours, annulation.
- [ ] `npx vitest run supabase` ; preuve par mutation des protections contre le doublon ; commit.

### Task B : La vente, l'offre de 50 %, la page carte (serveur)

**Files:** Create `leo-offre/index.ts`, `leo-checkout/index.ts`, `_shared/leoVente.ts`, `_shared/helcimOffreLeo.ts`, leurs tests ; Modify `config.toml`, `continuite-session/index.ts`, `abonnement-carte/index.ts`, `_shared/helcimAnnulation.ts`, `_shared/helcimBalance.ts`, `_shared/helcimFiche.ts`, `_shared/helcimGestes.ts`, `abonnement-membre/index.ts`, `docs/continuite-api.md`.

`abonnementLeoOuContinuiteVivant` est écrit par A. B le reçoit en paramètre de `creerVenteLeo` (`d.vivant`) ; `leo-checkout` importe `../_shared/leoPaiement.ts`, présent après la réunion des branches.

**Produces (contrat HTTP, lu par C):**
```
GET  leo-offre     200 { processeur: 'helcim' | 'stripe', offre: [{ formule, intervalle_mois, montant_cents, total_cents }] }
POST leo-checkout  { prenom, nom, courriel, telephone, turnstile_token, formule }
   200 { processeur:'helcim', checkout_token, session_id } | { deja_paye:true, session_id } | { formulaire:true }
   409 { erreur:'courriel_non_admissible', message }   (forme exacte : celle de repondreErreur)
GET  continuite-session   type: 'leo' pour une vente Léo
POST abonnement-carte { jeton, action:'lire' } ajoute
   produit: 'continuite' | 'leo'
   prochain_paiement: { date, montant_cents } | null          (taxes comprises)
   offre_50: { disponible: boolean, date: string | null, montant_cents: number | null }   (toujours false hors Léo)
POST abonnement-carte { jeton, action:'accepter_offre' }  200 { ok:true } | 409 { message }
```
Les champs existants de `lire` ne changent pas.

- [ ] Tests puis code de `creerVenteLeo` : fermé, testeuse, aucun dossier, deux dossiers, déjà vivant, vente ouverte avec `client_id` du dossier et `type: 'leo'`, déjà payé, Helcim en panne.
- [ ] Tests puis code de l'offre : montant à 50 % mensuel et annuel, montant de test, double clic, déjà prise sur un ancien abonnement, refusée si en retard, suspendu, annulé, en vérification ou rabais déjà posé.
- [ ] `helcimBalance.ts` : `demande` et `ghl` acceptent `null` ; verrou selon le produit ; NEO Continuité inchangée.
- [ ] Textes qui nomment NEO Continuité pour un abonnement Léo corrigés (fiche, gestes, annulation).
- [ ] `npx vitest run supabase` ; mutation du verrou ; commit.

### Task C : Le site

**Files:** Modify `views/AbonnementLeo.tsx`, `views/AbonnementCarte.tsx`, `lib/abonnement/{api,logique}.ts`, `lib/continuite/{types,merci}.ts`, `views/ContinuiteMerci.tsx`, `scripts/test-abonnement-carte.ts` ; Create `lib/leo/{api,logique,mock}.ts`, `components/leo/PaiementLeo.tsx`, `scripts/test-leo-helcim.ts`.

- [ ] Prix affichés inchangés. Formulaires GHL par défaut ; nouveau formulaire si `processeur === 'helcim'` ou `?essai=1`. Réponse `formulaire: true`, `leo-offre` en erreur ou plus de 5 s : formulaires GHL.
- [ ] La case de consentement reste exigée avant de payer ; son texte sur l'annulation reste vrai dans les deux cas.
- [ ] Fenêtre fermée, refus, paiement non confirmé, déjà payé : mêmes protections que `components/evaluation-reprise/Paiement.tsx` (réutilisées).
- [ ] `/abonnement/carte` : `choixAnnulation` ne renvoie jamais `app` pour Léo ; « Changer de forfait » caché ; offre de 50 % avant la confirmation si `offre_50.disponible` ; sans `produit` (ancien serveur), `forfait === 'Léo'` suffit.
- [ ] Page merci : texte Léo pour `type: 'leo'`.
- [ ] Simulation locale par `NEXT_PUBLIC_LEO_MOCK`, tests `tsx`, `tsc --noEmit`, `next build`, vérification à l'écran mobile et bureau ; commit.

### Task D : Réunion, relecture, publication préparée (coordonnateur)

- [ ] Réunir B dans `claude/helcim-lot-4`, relancer tous les tests des deux dépôts.
- [ ] Relecteurs neufs : argent et accès ; vente et vie privée ; site. Corriger, relire les corrections.
- [ ] Préparer sans appliquer : le changement Make, la fiche de livraison, le retour arrière.
