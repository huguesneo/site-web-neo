# Helcim, lot 1 : socle, vente et débit NEO Continuité — plan de construction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vendre NEO Continuité et le Suivi à la carte par Helcim à des testeurs, puis débiter la carte gardée à chaque date de paiement, avec refus, nouvelle carte, annulation à la fin prévue, fiche admin et reçu QuickBooks automatique.

**Architecture:** Des modules partagés dans `supabase/functions/_shared/` de l'app NEO portent les règles (pures), le client Helcim, la vente et le débit. Des edges minces les appellent. `leo_subscriptions` et `subscription_payments` restent les tables lues par les écrans et par Make ; un adaptateur présente un abonnement Helcim sous la forme `StripeSubscriptionLike`, pour réutiliser les règles existantes. Le site ouvre la fenêtre HelcimPay.js.

**Tech Stack:** Deno (Supabase Edge Functions), PostgreSQL et pg_cron, TypeScript, Vitest, React ; Next.js pour le site ; API Helcim v2 ; Make.

**Spec:** `docs/superpowers/specs/2026-12-22-continuite-helcim-design.md` (dépôt du site)

## Les quatre plans

La conception compte quatre lots. Ce plan couvre le lot 1. Les plans des lots 2 (« Modifier », bris, offre à 50 %, reçus des balances), 3 (Évaluation de reprise) et 4 (Léo) seront écrits à la fin du lot précédent, sur les interfaces réellement construites. **NEO Continuité n'ouvre pas à toutes avant la fin du lot 2.**

## Global Constraints

- Dépôts : app = `/Users/huguesneo/NEO/dev/app-neo-officiel`, dans un worktree neuf créé depuis `origin/main`, jamais dans le dossier principal (il contient le travail de quelqu'un d'autre). Site = ce dépôt.
- Lire `CLAUDE.md` de l'app et `docs/CHANTIER-LEO-PAYANT.md` avant la tâche 1.
- Une règle métier à un seul endroit. Dates de journée par `todayMontreal()`, jamais `toISOString()`.
- Chaque règle critique est vérifiée par mutation : la casser, voir un test rougir, la remettre.
- Aucune migration appliquée, fonction déployée, modification Make ou fusion sans l'accord de Hugues au moment de le faire. Avant tout déploiement : `git fetch origin && git merge-base --is-ancestor origin/main HEAD`.
- Migrations : ajouts seulement. RLS active sur les nouvelles tables, aucune policy.
- Le jeton de carte et le `secretToken` ne sortent jamais vers le navigateur, un journal ou Slack.
- Un résultat inconnu n'est jamais réessayé automatiquement. La réservation `en_cours` en base précède chaque appel de débit.
- Montants en cents (entiers) partout, sauf dans `subscription_payments` (dollars, comme aujourd'hui).
- Taxes : `taxesSur` de `continuiteBalance.ts`. Aucune autre formule.
- Identifiants publics : `hlc_<uuid>`. Client Helcim : `CONT-<12 premiers caractères hexadécimaux de l'inscription>`. Factures : `CONT-`, `CARTE-`.
- Essais : 3 au plus, à 3 jours d'intervalle (jours 0, 3 et 6), puis suspension. Fermeture après 30 jours de suspension, sans engagement seulement.
- Adresses contenant « helcim » interdites pour une fonction appelée par Helcim. Ce lot n'a aucun webhook.
- Le dépôt du site est public : ni secret, ni donnée de cliente, ni chiffre de revenu.
- Aucun changement de réponse pour une cliente Stripe. Tous les tests existants restent verts.
- Textes à la cliente : français, tutoiement, courts. Ce que l'équipe lit : français.
- Dans les blocs de tests, le titre fixe l'attente et `…` le corps à écrire ; un titre qui porte des valeurs les impose.
- Hugues tape lui-même les cartes et pose lui-même les secrets.

## Review Focus

1. **Deux onglets ou un double clic sur « payer »** : un seul abonnement actif. Le deuxième paiement est « à rembourser », avec une alerte (tâche 6).
2. **Onglet fermé juste après le paiement** : l'accès arrive en moins de 15 minutes, sans action de la cliente (tâche 7).
3. **Nom accentué ou avec une barre oblique** (« Hélène », « Roy/Côté ») : la réponse Helcim est reconnue valide (tâche 2).
4. **Achat le 31, ou le 29 février** : la date de paiement revient au 31 après un mois court, sans mois sauté ni doublé (tâche 3).
5. **Annulation ou nouvelle carte pendant que le débit du matin tourne** : jamais deux débits, et jamais un débit après la fin prévue (tâches 8 et 10).

## Fichiers

**App, nouveaux** (`supabase/functions/`)

| Fichier | Rôle |
|---|---|
| `_shared/helcimFormat.ts` | Conversions et lecture des réponses Helcim (pur) |
| `_shared/helcimHash.ts` | Vérification de la réponse de la fenêtre (pur) |
| `_shared/helcimApi.ts` | Appels HTTP à Helcim, `fetch` injecté |
| `_shared/helcimRegles.ts` | Choix du processeur, dates, essais, suspension, reprise (pur) |
| `_shared/helcimAdaptateur.ts` | Abonnement Helcim → `StripeSubscriptionLike` et ligne `leo_subscriptions` (pur) |
| `_shared/helcimPaiement.ts` | Effets d'une échéance payée |
| `_shared/helcimVente.ts` | Ouvrir une fenêtre, confirmer, terminer la vente, rattraper |
| `_shared/helcimDebit.ts` | Débiter une échéance ; passage du matin |
| `_shared/helcimCarte.ts` | Liens personnels et nouvelle carte |
| `paiement-confirmer/`, `paiement-abandonner/` | Endpoints publics du site |
| `abonnements-debits/`, `abonnements-rattrapage/` | Tâches planifiées |
| `abonnement-membre/` | Porte de la cliente (détient la clé de service) |
| `abonnement-carte/` | Page « nouvelle carte » |
| `abonnement-admin/` | Gestes de l'équipe |

**App, modifiés :** `_shared/continuiteInscriptions.ts`, `_shared/continuiteCarte.ts`, `_shared/continuitePaymentWriter.ts`, `_shared/paiementExport.ts`, `_shared/alerteDoubleAbonnement.ts`, `continuite-checkout-{public,naturo,carte}/index.ts`, `continuite-session/index.ts`, `stripe-portal/index.ts`, `continuite-credit-scheduler/index.ts`, `services/leoSubscriptionDisplay.ts`, `components/EngagementsPanel.tsx`, `supabase/config.toml`, `docs/continuite-api.md`, `docs/CHANTIER-LEO-PAYANT.md`.

**Site :** `lib/helcim/fenetre.ts`, `lib/abonnement/api.ts`, `app/abonnement/carte/page.tsx`, `views/AbonnementCarte.tsx` (nouveaux) ; `components/checkout/HelcimCheckout.tsx`, `components/continuite/SectionPaiement.tsx`, `lib/continuite/types.ts`, `views/ContinuiteMerci.tsx` (modifiés).

---

### Task 1: Base de données

**Files:**
- Create: `supabase/migrations/20261222120000_helcim_socle.sql`
- Test: `supabase/functions/_shared/helcimMigration.test.ts` (même méthode que `continuiteV2Migration.test.ts`)

**Interfaces:**
- Produces: les tables et colonnes ci-dessous, utilisées par toutes les tâches.

`helcim_abonnements` : `id uuid pk` (= l'id de l'inscription), `client_id uuid not null`, `produit` (`continuite`, `leo`), `palier`, `duree`, `intervalle_mois int` (1, 12), `price_id`, `prix_cents int`, `statut` (`essai`, `actif`, `en_retard`, `suspendu`, `termine`), `debut timestamptz`, `essai_fin timestamptz`, `ancre timestamptz`, `rang_ancre int default 0`, `fin_prevue timestamptz`, `suspendu_le date`, `termine_le date`, `metadata jsonb default '{}'`, `helcim_customer_code text`, `helcim_customer_id bigint`, `carte_jeton text`, `carte_marque`, `carte_4`, `carte_expiration`, `vendu_par uuid`, `test boolean default false`, `created_at`, `updated_at`.

`helcim_echeances` : `id uuid pk`, `abonnement_id uuid fk`, `nature` (`periode`, `balance`), `rang int`, `due_le date`, `palier`, `duree`, `sous_total_cents`, `rabais_cents default 0`, `tps_cents`, `tvq_cents`, `total_cents`, `statut` (`prevue`, `en_cours`, `payee`, `refusee`, `annulee`), `essais int default 0`, `prochain_essai date`, `tentative_le timestamptz`, `payee_le timestamptz`, `transaction_id text unique`, `erreur text`, `geste jsonb`, `appliquee_le timestamptz`, `reglee_par uuid`, `created_at`, `updated_at`.

`helcim_sessions` : `id uuid pk`, `checkout_token text unique`, `secret_token text`, `type` (`purchase`, `verify`), `motif` (`continuite`, `a_la_carte`, `evaluation`, `leo`, `nouvelle_carte`), `inscription_id`, `abonnement_id`, `courriel text`, `customer_code text`, `sous_total_cents`, `tps_cents`, `tvq_cents`, `total_cents`, `metadata jsonb`, `test boolean`, `statut` (`ouverte`, `payee`, `traitee`, `abandonnee`, `a_rembourser`), `transaction_id text unique`, `reponse jsonb` (sans jeton de carte), `carte_jeton text`, `erreur text`, `remboursee_le`, `created_at`, `updated_at`.

`helcim_liens` : `empreinte text pk`, `abonnement_id`, `usage` (`carte`, `annuler`), `expire_le timestamptz`, `created_at`. `helcim_passages` : `id`, `jour date`, `compte_rendu jsonb`, `ok boolean`, `created_at`.

- [ ] **Step 1: Écrire le test**, qui lit le fichier SQL et vérifie :
  - `enable row level security` pour les cinq tables, et aucun `create policy` ;
  - `leo_subscriptions.processeur text not null default 'stripe' check (processeur in ('stripe','helcim'))` ;
  - `subscription_payments_source` et `client_engagements` (source) contiennent `'helcim'` ; `type` contient `'balance'` et `'leo'` ; `kind` contient `'abonnement_leo'` ; `continuite_inscriptions_type_check` contient `'leo'` ; les contrôles `sub\_%` et `in\_%` de `continuite_demandes` et `continuite_retention` acceptent aussi `hlc\_%` ;
  - **toutes les valeurs déjà permises en production sont conservées** (les lister dans le test après l'étape 2) ;
  - `create unique index … on helcim_echeances (abonnement_id, rang) where nature = 'periode'` ;
  - `create unique index … on helcim_echeances (abonnement_id) where nature = 'balance' and (statut = 'en_cours' or (statut = 'payee' and appliquee_le is null))` ;
  - un bloc `ROLLBACK` commenté.
- [ ] **Step 2: Relever les contraintes réelles.** Lecture seule en production : `select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint where contype='c' and conrelid::regclass::text in ('subscription_payments','client_engagements','continuite_inscriptions','continuite_demandes','continuite_retention')`. Les migrations du dépôt se contredisent sur `continuite_inscriptions_type_check` : c'est la base qui fait foi.
- [ ] **Step 3: Lancer** `npx vitest run supabase/functions/_shared/helcimMigration.test.ts`. Attendu : FAIL, fichier absent.
- [ ] **Step 4: Écrire la migration**, dans une transaction.
- [ ] **Step 5: Relancer.** Attendu : PASS.
- [ ] **Step 6: Commit** `feat(helcim): tables et contraintes du socle`

### Task 2: Client Helcim

**Files:**
- Create: `_shared/helcimFormat.ts`, `_shared/helcimHash.ts`, `_shared/helcimApi.ts`
- Test: `_shared/helcimFormat.test.ts`, `_shared/helcimHash.test.ts`, `_shared/helcimApi.test.ts`

**Interfaces:**
- Consumes: `FetchLike` (`stripeApi.ts`).
- Produces:
```ts
// helcimFormat.ts (repris de NEO KPI, helcimFormat.js)
centsVersDollars(c: number): number;  dollarsVersCents(m: unknown): number;  texteHelcim(s: unknown): string;
marqueCarte(t: unknown): string | null;  quatreDerniers(n: unknown): string | null;  expirationCarte(mmaa: unknown): string | null;
type Issue = 'paye' | 'refuse' | 'inconnu';
lireReponseDebit(http: number, data: any): { http: number; statut: string | null; transactionId: string | null; message: string; cardType: string | null };
issueDebit(http: number, statut: string | null): Issue;
// helcimHash.ts
lireReponseFenetre(brut: unknown): { donnees: Record<string, unknown>; hash: string } | null;  // accepte { data, hash } du site
hashValide(donnees: unknown, hash: unknown, secretToken: string): Promise<boolean>;
// helcimApi.ts
interface HelcimDeps { fetch: FetchLike; jetonApi: string; jetonPay: string; ipServeur: string; delaiMs?: number }
interface TransactionHelcim { transactionId: string; amountCents: number; statut: string; type: string; cardToken: string | null; cardType: string | null; dateCreated: string }
interface CarteHelcim { cardToken: string; cardF6L4: string; cardExpiry: string }
connexionOk(d): Promise<boolean>;
ouvrirFenetre(d, a: { type: 'purchase' | 'verify'; totalCents: number; customerCode: string; clientExiste: boolean; nom: string; courriel: string; telephone: string | null }): Promise<{ checkoutToken: string; secretToken: string }>;
debiterCarte(d, a: { cle: string; totalCents: number; carteJeton: string; customerCode: string }): Promise<{ issue: Issue; transactionId: string | null; message: string }>;
trouverClient(d, customerCode: string): Promise<number | null>;
cartesDuClient(d, customerId: number): Promise<CarteHelcim[]>;
transactionsDuClient(d, customerCode: string, depuisIso: string): Promise<TransactionHelcim[]>;
```

- [ ] **Step 1: Écrire les tests** en reprenant les cas de `helcimFormat.test.js`, `helcimHash.test.js` et `prelevement.test.js` de NEO KPI (`git show origin/main:…`), plus :
```ts
it('hash : accents et barre oblique', async () => {
  const d = { contactName: 'Hélène Roy/Côté', amount: '57.48' };
  const json = '{"contactName":"H\\u00e9l\\u00e8ne Roy\\/C\\u00f4t\\u00e9","amount":"57.48"}';
  expect(await hashValide(d, createHash('sha256').update(json + 'sec').digest('hex'), 'sec')).toBe(true);
  expect(await hashValide(d, 'a'.repeat(64), 'sec')).toBe(false);
});
it('un refus de la banque arrive en HTTP 500', () => expect(issueDebit(500, 'DECLINED')).toBe('refuse'));
it('500 sans statut, 409, 429 : inconnu', () => { for (const h of [500, 409, 429]) expect(issueDebit(h, null)).toBe('inconnu'); });
it('réseau coupé ou délai dépassé pendant un débit : inconnu, sans exception', async () => { /* fetch qui rejette → issue 'inconnu' */ });
it('débit : POST /payment/purchase, montant en dollars, idempotency-key, jeton API', async () => { /* 5748 cents → amount 57.48, currency CAD */ });
it('fenêtre : jeton HelcimPay, verify à 0, customerRequest si le client est neuf, customerCode seul sinon', async () => {});
```
  Remplir les corps marqués avec un `fetch` espion ; les attentes sont celles du titre.
- [ ] **Step 2: Lancer** `npx vitest run supabase/functions/_shared/helcim`. Attendu : FAIL, modules absents.
- [ ] **Step 3: Implémenter.** Reprendre le code de NEO KPI, `Deno.env` remplacé par `HelcimDeps`. Délai par défaut 20 s. `debiterCarte` ne lève jamais ; les lectures lèvent.
- [ ] **Step 4: Relancer.** Attendu : PASS.
- [ ] **Step 5: Mutation :** retirer l'échappement `\/` puis traiter `500` sans statut comme un refus. Un test rougit chaque fois.
- [ ] **Step 6: Commit** `feat(helcim): client API et vérification des réponses`

### Task 3: Règles et adaptateur

**Files:**
- Create: `_shared/helcimRegles.ts`, `_shared/helcimAdaptateur.ts`
- Test: `_shared/helcimRegles.test.ts`, `_shared/helcimAdaptateur.test.ts`

**Interfaces:**
- Consumes: `ajouterMoisUtc`, `engagementCourant` (`continuiteAnnulation.ts`), `taxesSur`, `addDaysToDateStr`, `civilDateMontreal`, `StripeSubscriptionLike`, `SubscriptionState`.
- Produces:
```ts
// helcimRegles.ts
type Produit = 'continuite' | 'a_la_carte' | 'evaluation' | 'leo';
interface AbonnementHelcim { /* les colonnes de helcim_abonnements */ }
interface EcheanceHelcim { /* les colonnes de helcim_echeances */ }
choisirProcesseur(a: { produit: Produit; courriel: string; ventes: string; testeurs: string }): { processeur: 'stripe' | 'helcim'; testeur: boolean };
montants(sousTotalCents: number, rabaisCents?: number): { sousTotalCents; rabaisCents; tpsCents; tvqCents; totalCents };
montantsDeTest(totalCents: number): ReturnType<typeof montants>;   // total exact ; taxes déduites, reste avant taxes
ancreDuJour(jour: string): number;                                  // midi UTC de la date civile, epoch secondes
instantEcheance(a: AbonnementHelcim, rang: number): number;         // ancre + (rang − rang_ancre) × intervalle_mois
dateEcheance(a: AbonnementHelcim, rang: number): string;
aDebiter(e: EcheanceHelcim, a: AbonnementHelcim, aujourdhui: string): boolean;
apresRefus(e: EcheanceHelcim, aujourdhui: string): { essais: number; prochainEssai: string | null; suspendre: boolean };
cleIdempotence(echeanceId: string, essai: number): string;          // uuid sans tirets + '-' + essai
repriseApresSuspension(a: AbonnementHelcim, rangImpaye: number, aujourdhui: string): Pick<AbonnementHelcim, 'ancre' | 'rang_ancre' | 'metadata' | 'statut' | 'suspendu_le'>;
doitFermer(a: AbonnementHelcim, aujourdhui: string): boolean;       // suspendu depuis 30 jours, aucun engagement en cours
// helcimAdaptateur.ts
commeAbonnementStripe(a: AbonnementHelcim, premierRangImpaye: number): StripeSubscriptionLike;
etatCommercial(a: AbonnementHelcim, premierRangImpaye: number, courriel: string): SubscriptionState & { palier: string | null; client_id: string; processeur: 'helcim'; trial_end: string | null };
```

- [ ] **Step 1: Écrire les tests des règles**
```ts
it('interrupteur : liste vide = Stripe ; produit listé = Helcim ; testeur = Helcim', …);
it('montants 49,99 $ : TPS 250, TVQ 499, total 5748', () => expect(montants(4999)).toMatchObject({ tpsCents: 250, tvqCents: 499, totalCents: 5748 }));
it('montants de test : total exact', () => { const m = montantsDeTest(100); expect(m.sousTotalCents + m.tpsCents + m.tvqCents).toBe(100); });
it('ancre le 31 janvier 2027 : 28 février, 31 mars, 30 avril', …);
it('ancre le 29 février 2028, annuel : 28 février 2029, puis 29 février 2032 au rang 4', …);
it('la date civile ne bouge pas au changement d’heure (mars et novembre)', …);
it('à débiter : prévue et due ; refusée et essai arrivé ; jamais en_cours, payée, annulée', …);
it('jamais à débiter si l’abonnement est suspendu ou terminé, ou si due_le ≥ fin_prevue', …);
it('refus : +3 jours, +3 jours, puis suspension', …);           // essais 1, 2, 3
it('reprise : 6 mois, 2 payés, reprise le 10 mai → engagement_mois "4", ancre 10 mai, engagement_fin 10 septembre, engagement_origine conservée', …);
it('fermeture : 30 jours sans engagement oui ; 29 jours non ; engagement en cours jamais', …);
```
  Écrire les corps avec exactement ces valeurs. Pour les 9 prix, comparer `montants` à des factures Stripe réelles relevées en lecture seule (montants seulement, sans identifiant de cliente).
- [ ] **Step 2: Écrire les tests de l'adaptateur.** Pour un abonnement mensuel, 6 mois et 12 mois : `engagementCourant` rend `ok: true` et la bonne fin ; `planAnnulation` rend `fin_periode` ou `fin_engagement` à la bonne date ; `toDisplay` rend `active`, `cancelling`, `past_due` ; `canResume` est vrai après une annulation programmée ; après `repriseApresSuspension`, `engagementCourant` reste `ok: true`.
- [ ] **Step 3: Lancer** `npx vitest run supabase/functions/_shared/helcimRegles.test.ts supabase/functions/_shared/helcimAdaptateur.test.ts`. Attendu : FAIL.
- [ ] **Step 4: Implémenter.** Statuts : `essai` → `trialing`, `actif` → `active`, `en_retard` → `past_due`, `suspendu` → `unpaid`, `termine` → `canceled`. `cancel_at` = `fin_prevue`. Fin de période = `instantEcheance(premierRangImpaye)`. `livemode: true`.
- [ ] **Step 5: Relancer.** Attendu : PASS. **Mutation :** calculer l'échéance depuis la précédente au lieu de l'ancre (le 31 se perd) ; ne pas réécrire `engagement_debut` à la reprise.
- [ ] **Step 6: Commit** `feat(helcim): règles de dates, essais, suspension et adaptateur`

### Task 4: Écriture d'un paiement

**Files:**
- Create: `_shared/helcimPaiement.ts`
- Modify: `_shared/continuitePaymentWriter.ts`, `_shared/continuiteCarte.ts`, `_shared/paiementExport.ts`, `_shared/alerteDoubleAbonnement.ts`
- Test: `_shared/helcimPaiement.test.ts`, et les tests existants de ces modules

**Interfaces:**
- Consumes: `enregistrerPaiement`, `exporterUnPaiement`, `etatCommercial`, `montants`, `dateEcheance`.
- Produces:
```ts
interface DepsHelcim { db: any; helcim: HelcimDeps; export: DepsExport; slackUrl: string | null; ghlJeton: string | null; siteUrl: string; aujourdhui: string; maintenantIso: string }
appliquerPaiement(d: DepsHelcim, echeanceId: string): Promise<{ note: string }>;   // idempotent
creerEcheanceSuivante(d: DepsHelcim, a: AbonnementHelcim, rang: number): Promise<void>; // rien si due ≥ fin_prevue
ecrireEtat(d: DepsHelcim, abonnementId: string): Promise<void>;                     // upsert leo_subscriptions
```
- `PaiementAEnregistrer.source` et `enregistrerDebutEssai` acceptent `'helcim'` ; nouveau champ facultatif `exporter?: boolean` (défaut `true` ; `false` → `export_status: 'non_exporte'`). `enregistrerAchatCarte` accepte `source` et `exporter`.

- [ ] **Step 1: Écrire les tests** (base simulée `fakePostgrest`) :
```ts
it('échéance payée → 1 paiement, 1 entente (1 mois + 7 jours), état actif, échéance suivante, export', …);
it('appelée deux fois : rien en double, appliquee_le inchangée', …);
it('interrompue après le paiement : le deuxième appel complète l’état et l’échéance suivante', …);
it('serie = hlc_<abonnement>, stripe_invoice_id = hlc_<échéance>, source = helcim partout, rencontre comprise', …);
it('premier débit après un essai : type premier_paiement', …);
it('abonnement de test : export_status non_exporte, aucun appel à Make', …);
it('fin prévue atteinte : aucune échéance suivante', …);
it('charge Make : processeur helcim ; la charge Stripe est identique à celle d’aujourd’hui, clé pour clé', …);
```
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter.** Ordre : paiement, état, échéance suivante, `appliquee_le`, export, `verifierDoubleAbonnement`. L'export et l'alerte ne lèvent pas.
- [ ] **Step 4: Relancer toute la suite** `npx vitest run`. Attendu : PASS, dont tous les tests `stripe-webhook`. **Mutation :** poser `appliquee_le` en premier ; le test « interrompue » rougit.
- [ ] **Step 5: Commit** `feat(helcim): effets d'un paiement, source helcim`

### Task 5: Ouvrir la vente

**Files:**
- Create: `_shared/helcimVente.ts`
- Modify: `_shared/continuiteInscriptions.ts` (`creerVente`), `_shared/continuiteCarte.ts` (`creerVentePaiementUnique`), les trois `continuite-checkout-*/index.ts`, `docs/continuite-api.md`
- Test: `_shared/helcimVente.test.ts`, `continuite-checkout-{public,naturo,carte}/index.test.ts`

**Interfaces:**
- Consumes: `choisirProcesseur`, `montants`, `montantsDeTest`, `ouvrirFenetre`, `listerPrixContinuite`.
- Produces:
```ts
type ReponseVente = { ok: true; clientSecret: string; inscriptionId: string }
  | { ok: true; processeur: 'helcim'; checkoutToken: string; sessionId: string; inscriptionId: string }
  | { ok: true; dejaPaye: true; sessionId: string } | EchecVente;
ouvrirSession(d: DepsHelcim, a: { motif: 'continuite' | 'a_la_carte' | 'nouvelle_carte'; type: 'purchase' | 'verify'; sousTotalCents: number; inscriptionId: string | null; abonnementId: string | null; customerCode: string; clientExiste: boolean; coordonnees: Coordonnees; test: boolean; metadata: Record<string, string> }): Promise<{ checkoutToken: string; sessionId: string }>;
```
  Réponse HTTP Helcim : `{ processeur: 'helcim', checkout_token, session_id: 'hlc_<uuid>' }`. Secrets lus par les edges : `VENTES_HELCIM`, `HELCIM_TESTEURS`, `HELCIM_MONTANT_TEST_CENTS`, `HELCIM_API_TOKEN`, `HELCIM_PAY_TOKEN`, `HELCIM_IP_SERVEUR`.

- [ ] **Step 1: Écrire les tests**
```ts
it('VENTES_HELCIM vide : réponse et appels Stripe identiques à aujourd’hui', …);
it('continuite listé : aucune écriture chez Stripe, inscription avec stripe_session_id = hlc_<session>, fenêtre purchase au total taxes comprises', …);
it('semaine 15 : fenêtre verify à 0, trial_end et date_premier_paiement écrites', …);
it('testeur : montant de HELCIM_MONTANT_TEST_CENTS, session test = true', …);
it('testeur sans montant de test : prix réel, test = false', …);
it('abonnement Helcim vivant au dossier du jeton : 409, comme pour Stripe', …);
it('Helcim refuse d’ouvrir : inscription en echec, 502, aucun secret dans la réponse ni le journal', …);
it('la réponse ne contient jamais secret_token', …);
it('session non confirmée du même courriel et du même motif, payée chez Helcim : vente terminée, aucune nouvelle fenêtre, réponse { deja_paye: true, session_id }', …);
```
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter.** Le choix du processeur se fait après les contrôles communs (dossier, double abonnement, semaine 15) et avant le client Stripe. Le dernier test dépend de `rattraperSession` (tâche 6) : l'écrire ici en `it.todo`, l'activer à la tâche 6.
- [ ] **Step 4: Relancer** `npx vitest run supabase/functions`. Attendu : PASS.
- [ ] **Step 5: Mettre à jour `docs/continuite-api.md`** : les deux réponses, `deja_paye`, `session_id` en `hlc_…`, `paiement-confirmer`, `paiement-abandonner`.
- [ ] **Step 6: Commit** `feat(helcim): ouverture de la vente derrière l'interrupteur`

### Task 6: Confirmer et terminer la vente

**Files:**
- Modify: `_shared/helcimVente.ts`, `continuite-session/index.ts`, `supabase/config.toml` (`verify_jwt = false` pour les deux edges)
- Create: `paiement-confirmer/index.ts`, `paiement-abandonner/index.ts`
- Test: `_shared/helcimVente.test.ts`, `paiement-confirmer/index.test.ts`, `paiement-abandonner/index.test.ts`, `continuite-session/index.test.ts`

**Interfaces:**
- Produces:
```ts
type ResultatConfirmation = { ok: true; sessionId: string } | { ok: false; code: 'introuvable' | 'reponse_invalide' | 'refuse' | 'en_verification' };
confirmerSession(d: DepsHelcim, a: { checkoutToken: string; reponse: unknown }): Promise<ResultatConfirmation>;
terminerSession(d: DepsHelcim, sessionId: string): Promise<{ statut: 'traitee' | 'a_rembourser' | 'echec'; note: string }>; // idempotent
rattraperSession(d: DepsHelcim, sessionId: string): Promise<'payee' | 'rien'>;
```
  `POST paiement-confirmer { checkout_token, reponse: { data, hash } }` → `200 { ok: true, session_id }` ou une erreur. `POST paiement-abandonner { checkout_token }` → `{ paye: boolean, session_id? }`. CORS : `CONTINUITE_CORS_ORIGINS`.

- [ ] **Step 1: Écrire les tests**
```ts
it('réponse valide : session payee puis traitee, abonnement, échéance 0 payée, accès', …);
it('hash invalide : rien d’écrit, alerte Slack sans jeton', …);
it('montant ou devise différents : en_verification, alerte, aucun abonnement', …);
it('statut DECLINED : refuse, session encore ouverte', …);
it('confirmée deux fois, même en parallèle : un seul abonnement', …);
it('confirmation et rattrapage simultanés : un seul abonnement', …);
it('panne de la base après payee : la session reste payee ; terminerSession la complète plus tard', …);
it('verify : abonnement en essai, échéance 0 prévue à date_premier_paiement, enregistrerDebutEssai appelé', …);
it('dossier avec un abonnement Continuité vivant, Stripe ou Helcim : a_rembourser, aucun abonnement, aucune échéance, alerte', …);
it('verify avec un abonnement vivant : aucun abonnement, alerte sans remboursement', …);
it('à la carte : enregistrerAchatCarte, aucun abonnement', …);
it('plusieurs dossiers au même courriel : session payee, une seule alerte, reprise après rattachement', …);
it('continuite-session : hlc_ traitee ou payee → complete ; ouverte → ouverte ; cs_ inchangé', …);
it('abandon : paiement trouvé chez Helcim → paye true ; sinon false', …);
```
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter.** `confirmerSession` passe `ouverte` → `payee` en une mise à jour conditionnelle qui écrit aussi la transaction et la carte ; c'est elle qui arbitre. `terminerSession` : `relierInscription`, contrôle de l'abonnement vivant, `helcim_abonnements` (id = inscription), échéance 0, `appliquerPaiement`, expiration de la carte (facultatif), `traitee`. Métadonnées : `engagement_fin`, `palier`, `duree`, comme `paramsCheckoutContinuite`. `rattraperSession` : `purchase` = transaction `APPROVED`, même total, après l'ouverture ; `verify` = une carte sur le client. Activer le test `it.todo` de la tâche 5.
- [ ] **Step 4: Relancer.** Attendu : PASS. **Mutation :** retirer la condition `statut = 'ouverte'` ; retirer le contrôle de l'abonnement vivant ; ne plus comparer le montant.
- [ ] **Step 5: Commit** `feat(helcim): confirmation et fin de vente`

### Task 7: Rattrapage des fenêtres fermées

**Files:**
- Create: `abonnements-rattrapage/index.ts`, `supabase/migrations/20261222130000_cron_helcim.sql`
- Test: `abonnements-rattrapage/index.test.ts`

**Interfaces:**
- Consumes: `rattraperSession`, `terminerSession`, `appliquerPaiement`.
- Produces: `rattraper(d: DepsHelcim): Promise<{ sessions: number; terminees: number; erreurs: string[] }>`. En-tête `x-neo-secret`, secret `GHL_WEBHOOK_SECRET`, comme `continuite-credit-scheduler`.

- [ ] **Step 1: Écrire les tests**
```ts
it('aucune session à voir : aucun appel à Helcim', …);
it('ouverte depuis plus de 5 minutes et payée chez Helcim : vente terminée', …);
it('ouverte depuis plus de 24 h et sans paiement : abandonnee', …);
it('payee mais pas traitee : terminée sans appel à Helcim', …);
it('échéance payee sans appliquee_le : effets repris, aucun débit', …);
it('Helcim injoignable : la session reste ouverte, réponse 500', …);
it('mauvais secret : 401', …);
```
- [ ] **Step 2: Lancer.** Attendu : FAIL. **Step 3: Implémenter.** **Step 4: Relancer.** Attendu : PASS.
- [ ] **Step 5: Écrire la migration des tâches planifiées** sur le modèle de `20261208190000_cron_programme_auto.sql` : `abonnements-rattrapage` à `*/10 * * * *` et `abonnements-debits` à `0 11 * * *`. En-tête : à appliquer après le déploiement des deux edges.
- [ ] **Step 6: Commit** `feat(helcim): rattrapage des paiements non confirmés`

### Task 8: Débit du matin

**Files:**
- Create: `_shared/helcimDebit.ts`, `abonnements-debits/index.ts`
- Modify: `continuite-credit-scheduler/index.ts` (contrôle du passage)
- Test: `_shared/helcimDebit.test.ts`, `abonnements-debits/index.test.ts`, `continuite-credit-scheduler/index.test.ts`

**Interfaces:**
- Consumes: `aDebiter`, `apresRefus`, `cleIdempotence`, `doitFermer`, `debiterCarte`, `connexionOk`, `appliquerPaiement`, `ecrireEtat`.
- Produces:
```ts
debiterEcheance(d: DepsHelcim, echeanceId: string): Promise<{ issue: Issue | 'non_prise'; message: string }>; // aussi utilisée par la nouvelle carte et l'admin
passageDuMatin(d: DepsHelcim): Promise<{ ok: boolean; payes: number; refuses: number; inconnus: number; fermes: number; termines: number }>;
```

- [ ] **Step 1: Écrire les tests**
```ts
it('approuvé : échéance payée avec transaction, effets appliqués', …);
it('refus 1 : en_retard, prochain essai +3 jours, avis « nouvelle carte », alerte Slack', …);
it('refus 2 : +3 jours, aucun nouvel avis ; refus 3 : suspendu, statut unpaid', …);
it('réussi au jour 3 : actif, dates suivantes inchangées', …);
it('inconnu : reste en_cours ; le lendemain aucun débit, nouvelle alerte', …);
it('deux passages simultanés : un seul appel à Helcim', …);
it('annulée ou fin prévue écrite entre la lecture et la réservation : aucun débit', …);
it('Helcim injoignable : aucun débit, alerte, HTTP 500', …);
it('une échéance qui lève n’arrête pas les autres', …);
it('fin prévue atteinte : terminé, statut canceled, aucun débit', …);
it('suspendu depuis 30 jours sans engagement : terminé, échéance annulée ; avec engagement : rien', …);
it('balance en_cours ou payée sans geste appliqué : aucun débit de période', …);
it('un passage écrit helcim_passages ; à 13 h UTC, son absence envoie une alerte si un abonnement Helcim est vivant', …);
```
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter.** Réservation : mise à jour conditionnelle de l'échéance vers `en_cours` (statut `prevue` ou `refusee`, même `essais` qu'à la lecture), puis relecture de l'abonnement ; s'il n'est plus débitable, l'échéance reprend son statut et rien n'est débité. L'avis « nouvelle carte » est une fonction injectée, fournie à la tâche 9. Une échéance à la fois.
- [ ] **Step 4: Relancer.** Attendu : PASS. **Mutation :** retirer la condition de réservation ; traiter l'inconnu comme un refus ; retirer la relecture.
- [ ] **Step 5: Commit** `feat(helcim): débit à la date de paiement`

### Task 9: Nouvelle carte

**Files:**
- Create: `_shared/helcimCarte.ts`, `abonnement-carte/index.ts`
- Modify: `_shared/helcimVente.ts` (motif `nouvelle_carte`), `supabase/config.toml`
- Test: `_shared/helcimCarte.test.ts`, `abonnement-carte/index.test.ts`

**Interfaces:**
- Consumes: `hacher`, `ajouterTag` (`ghlEvaluation.ts`), `ouvrirSession`, `debiterEcheance`, `repriseApresSuspension`.
- Produces:
```ts
creerLien(d: DepsHelcim, a: { abonnementId: string; usage: 'carte' | 'annuler'; dureeMinutes: number }): Promise<string>; // URL complète
lireLien(d: DepsHelcim, jeton: string, usage: 'carte' | 'annuler'): Promise<AbonnementHelcim | null>;
avertirRefus(d: DepsHelcim, abonnementId: string, totalCents: number): Promise<{ note: string }>;
remplacerCarte(d: DepsHelcim, sessionId: string): Promise<{ debite: Issue | 'rien' | 'non_prise' }>;
annulerParLien(d: DepsHelcim, abonnementId: string): Promise<{ ok: boolean; raison?: 'engagement' | 'statut' }>;
```
  `POST abonnement-carte { jeton, action: 'lire' | 'ouvrir' | 'annuler' }`. `lire` rend forfait, statut, carte (marque, 4 chiffres, expiration), montant dû, dates et montants des paiements passés. Lien : 32 octets aléatoires, seule l'empreinte est gardée. Durées : 30 jours après un refus, 15 minutes depuis l'app. GHL : tag `abonnement-paiement-refuse`, champs `GHL_CHAMP_LIEN_CARTE` et `GHL_CHAMP_MONTANT_DU`.

- [ ] **Step 1: Écrire les tests**
```ts
it('lien expiré, inconnu ou d’un autre usage : 404, même message', …);
it('lire ne rend ni nom, ni courriel, ni jeton', …);
it('nouvelle carte sans impayé : carte remplacée, aucun débit', …);
it('en retard : échéance refusée débitée tout de suite', …);
it('suspendu et approuvé : actif, date de paiement repartie d’aujourd’hui, engagement encore lisible', …);
it('suspendu et refusé : reste suspendu, nouvelle carte gardée', …);
it('échéance en_cours : aucun débit', …);
it('annuler, suspendu sans engagement → terminé, échéance annulée', …);
it('annuler, actif sans engagement → fin prévue à la fin de la période payée', …);
it('annuler, engagement en cours → refus et alerte à l’équipe', …);
it('avis : tag et deux champs GHL ; panne GHL → alerte Slack avec le nom et « envoyer le lien à la main »', …);
```
- [ ] **Step 2: Lancer.** Attendu : FAIL. **Step 3: Implémenter**, puis brancher `avertirRefus` dans `abonnements-debits`. **Step 4: Relancer.** Attendu : PASS.
- [ ] **Step 5: Mutation :** débiter une échéance `en_cours` ; accepter un lien expiré.
- [ ] **Step 6: Commit** `feat(helcim): nouvelle carte et avis de refus`

### Task 10: Écran d'abonnement de la cliente

**Files:**
- Create: `abonnement-membre/index.ts` (`verify_jwt = true`)
- Modify: `stripe-portal/index.ts`, `services/leoSubscriptionDisplay.ts`
- Test: `abonnement-membre/index.test.ts`, `stripe-portal/index.test.ts`, test de `leoSubscriptionDisplay`

**Interfaces:**
- Consumes: `dossierDeLaSession`, `commeAbonnementStripe`, `toDisplay`, `affichageContinuite`, `planAnnulation`, `metadataAnnulation`, `canResume`, `creerLien`.
- Produces: `POST abonnement-membre`, mêmes actions et mêmes réponses que `stripe-portal` (`status`, `portal`, `annuler`, `resume`, `palier_inferieur`), ou `{ ok: true, helcim: false }` si le dossier n'a aucun abonnement Helcim vivant.

- [ ] **Step 1: Écrire les tests**
```ts
it('HELCIM_ABONNEMENTS_ACTIFS différent de 1 : stripe-portal n’appelle pas abonnement-membre, réponses inchangées', …);
it('aucun abonnement Helcim : chemin Stripe, réponse identique clé pour clé', …);
it('dossier trouvé par courriel, sans auth_user_id : abonnement Helcim vu', …);
it('abonnement-membre en panne : status montre l’abonnement Stripe s’il existe, sinon stripe_unreachable, jamais « aucun »', …);
it('status : même forme que Stripe, bloc continuite compris', …);
it('portal manage : URL /abonnement/carte ; portal cancel avec engagement : engagement_en_cours et la date', …);
it('annuler : fin prévue écrite, échéance future à partir de cette date annulée, demande, tag GHL, Slack', …);
it('annuler pendant que l’échéance due est en_cours : fin prévue écrite, échéance en_cours intacte', …);
it('resume : fin prévue retirée, échéance suivante recréée une seule fois', …);
it('Léo sur Stripe et Continuité sur Helcim, ou l’inverse : status montre Continuité, alerte Slack une seule fois', …);
it('un abonnement d’un autre dossier n’est jamais atteint, même nommé dans la requête', …);
```
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter.** `stripe-portal` relaie avec l'en-tête `Authorization` reçu, délai 8 s, sans clé de service. Les textes de l'équipe qui nomment Stripe suivent `processeur` : « NEO réessaie », « État Helcim ». `portal cancel` sans engagement (anciennes versions) renvoie l'URL de `/abonnement/carte`, qui offre « Annuler mon abonnement ». La page `/abonnement/annuler`, avec l'offre à 50 %, arrive au lot 2.
- [ ] **Step 4: Relancer toute la suite.** Attendu : PASS. **Step 5: Commit** `feat(helcim): écran d'abonnement`

### Task 11: Fiche admin

**Files:**
- Create: `abonnement-admin/index.ts`, `services/abonnementHelcim.ts`, `components/admin/AbonnementHelcim.tsx`
- Modify: `components/EngagementsPanel.tsx`
- Test: `abonnement-admin/index.test.ts`, `services/abonnementHelcim.test.ts`

**Interfaces:**
- Consumes: `peutCreerAbonnementManuel` (règle admin existante, voir `continuite-export-manuel`), `debiterEcheance`, `appliquerPaiement`, `creerLien`, `planAnnulation`.
- Produces: `POST abonnement-admin { action, client_id, … }`, actions `lire`, `envoyer_lien`, `debiter`, `regler { echeance_id, passee, transaction_id? }`, `annuler`, `montant_prochain { sous_total_cents }`. Toute écriture exige `raison` et garde l'auteur et la date.

- [ ] **Step 1: Écrire les tests** : non-admin 403 ; `regler` payée exige un numéro de transaction, vérifie chez Helcim le montant et le statut, puis applique les effets une fois ; `regler` non passée remet l'échéance à débiter aujourd'hui sans compter un essai ; `regler` refusé si l'échéance n'est pas `en_cours` ; `montant_prochain` refusé sur une échéance déjà en cours, et n'affecte que la prochaine ; `debiter` seulement une échéance refusée ; aucune réponse ne contient le jeton de carte.
- [ ] **Step 2: Lancer.** Attendu : FAIL. **Step 3: Implémenter**, carte dans le style d'`EngagementsPanel`, confirmation avant chaque geste. **Step 4: Relancer.** Attendu : PASS.
- [ ] **Step 5: Regarder l'écran** dans l'app en local, avec des données simulées, en largeur ordinateur et mobile.
- [ ] **Step 6: Commit** `feat(helcim): fiche admin de l'abonnement`

### Task 12: Site

**Files:** ceux de la section « Fichiers », plus `scripts/test-helcim-fenetre.ts`

**Interfaces:**
- Consumes: les contrats des tâches 5, 6 et 9.
- Produces:
```ts
// lib/helcim/fenetre.ts
type ResultatFenetre = { etat: 'approuve' } | { etat: 'annule' | 'refuse' | 'erreur'; message: string };
ouvrirFenetreHelcim(a: { checkoutToken: string; confirmer: (r: { data: unknown; hash: string }) => Promise<{ ok: boolean; message?: string }>; abandonner: () => Promise<{ paye: boolean }>; onConfirmation?: () => void }): Promise<ResultatFenetre>;
// lib/continuite/types.ts
type CheckoutReponse = { client_secret: string } | { processeur: 'helcim'; checkout_token: string; session_id: string } | { deja_paye: true; session_id: string };
```

- [ ] **Step 1: Écrire `scripts/test-helcim-fenetre.ts`** (même méthode que `scripts/test-payment-helcim.ts`) : SUCCESS confirmé, SUCCESS dont la confirmation échoue (message « Ton paiement a été reçu mais n'a pas pu être confirmé. Ne repaie pas : écris-nous à info@neoperformance.ca. »), ABORTED puis HIDE, HIDE seul, HIDE déjà payé, message d'une autre session ignoré.
- [ ] **Step 2: Extraire la fenêtre** de `HelcimCheckout.tsx` vers `lib/helcim/fenetre.ts`. `payWithHelcim` garde sa signature et ses textes : la boutique ne change pas.
- [ ] **Step 3: Brancher `SectionPaiement`.** Réponse Stripe : inchangé. Réponse Helcim : fenêtre, écran d'attente pendant la confirmation, puis `/continuite/merci?session_id=…`. `deja_paye` : même page. Échec : message et nouveau jeton Turnstile. Texte : « Paiement sécurisé. Ta carte n'est jamais conservée par NEO. »
- [ ] **Step 4: `ContinuiteMerci`** : « La date de ton premier paiement figure dans ton reçu. »
- [ ] **Step 5: Page `/abonnement/carte`** (`noindex`) : forfait, carte actuelle, montant dû, paiements passés, « Changer ma carte », et « Annuler mon abonnement » s'il n'y a pas d'engagement en cours, avec la date de fin et une confirmation. Lien invalide : « Ce lien n'est plus valide. Ouvre ton abonnement dans l'app ou écris-nous à info@neoperformance.ca. »
- [ ] **Step 6: Vérifier** : le script de l'étape 1, `scripts/test-payment-helcim-routes.ts`, `npm run build`, puis la page en simulation (ordinateur et mobile). La vraie fenêtre ne s'affiche que sur www.neoperformance.ca.
- [ ] **Step 7: Commit** `feat(continuite): paiement Helcim et page nouvelle carte`

### Task 13: Reçus QuickBooks automatiques dans Make

**Files:** scénario Make 4964093. Documentation : `docs/CHANTIER-LEO-PAYANT.md`.

- [ ] **Step 1: Garder une copie du scénario actuel**, hors des dépôts (il contient des secrets).
- [ ] **Step 2: Montrer à Hugues la modification exacte et attendre son accord.** Le scénario sert aux clientes actuelles.
- [ ] **Step 3: Ajouter la branche « cliente absente de QuickBooks »**, sur le modèle des modules 9 et 10 du scénario 4882941. Conditions : client introuvable, article trouvé, type différent de `debut_essai` et `manuel`. Suite : créer la fiche (prénom, nom, courriel), créer le reçu avec les mêmes champs que le module 13, l'envoyer à la cliente, puis Slack : « Fiche QuickBooks créée pour … Vérifier qu'elle n'existe pas déjà sous un autre courriel. »
- [ ] **Step 4: Remplacer la condition de l'alerte actuelle** : elle part seulement si la création de la fiche ou du reçu échoue.
- [ ] **Step 5: Vérifier** qu'une cliente déjà présente passe par la même branche qu'avant : la prochaine exécution réelle suffit. La branche neuve est vérifiée à l'essai final de la tâche 14.

### Task 14: Livraison aux testeurs

- [ ] **Step 1: Préparer la fiche de livraison** `docs/superpowers/plans/2026-12-22-helcim-lot-1-livraison.md` (app) : commandes de déploiement et de retour arrière de chaque edge, script de restauration, liste des secrets.
- [ ] **Step 2: Hugues fournit** les deux jetons Helcim, les secrets `HELCIM_*`, le workflow GHL de carte refusée et ses deux champs. `VENTES_HELCIM` reste vide.
- [ ] **Step 3: Livrer dans cet ordre**, avec son accord à chaque étape : migration du socle ; site ; edges de l'app ; tâches planifiées ; `HELCIM_ABONNEMENTS_ACTIFS=1`. Contrôler après chaque étape qu'une session Stripe s'ouvre encore et que `stripe-portal` répond comme avant.
- [ ] **Step 4: Essais réels** avec le courriel testeur de Hugues, qui tape sa carte :

| Essai | Attendu |
|---|---|
| Paiement immédiat | Accès dans l'app, aucune exportation Make |
| Onglet fermé après le paiement | Accès en moins de 15 minutes |
| Lien naturo avant la semaine 15 | Carte validée à 0 $, aucun débit |
| Échéance avancée à aujourd'hui | Un seul débit, échéance suivante à la bonne date |
| Même passage relancé | Aucun débit |
| Carte refusée | Lien reçu par courriel, nouvelle carte, débit |
| Annulation puis reprise, web et mobile | Dates exactes |
| À la carte | Une rencontre au dossier |

- [ ] **Step 5: Essai final exporté** (`HELCIM_MONTANT_TEST_CENTS` retiré, prix réel) avec un courriel absent de QuickBooks : fiche, reçu, courriel du reçu, carte-cadeau, tags. Hugues rembourse ensuite dans Helcim et annule le reçu.
- [ ] **Step 6: Répondre aux deux points « À vérifier »** de la conception : rattrapage d'une fenêtre `verify`, forme d'un remboursement dans l'API (lue sur le remboursement de l'étape 5, utile au lot 3).
- [ ] **Step 7: Consigner** les décisions et résultats dans `docs/CHANTIER-LEO-PAYANT.md`, puis écrire le plan du lot 2.
