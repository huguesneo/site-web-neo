# NEO Continuité, Évaluation de reprise et Léo sur Helcim : conception

Date : 2026-12-22. Statut : approuvé par Hugues le 2026-12-22. Rien n'est codé.

Légende : **[Hugues]** = décidé par Hugues. **[Choix]** = proposé par Claude, à corriger au besoin. **[À vérifier]** = à confirmer avant ou pendant la construction.

## 1. Intention

NEO encaisse déjà par Helcim sur la boutique et dans NEO KPI. NEO Continuité, l'Évaluation de reprise et Léo sont encore vendus par Stripe (Léo par un formulaire GHL relié à Stripe). Hugues veut que tout passe par Helcim, sans le module d'abonnements de Helcim : la carte est gardée dans la voûte Helcim, et c'est NEO qui envoie un appel de débit à chaque date de paiement, comme dans NEO KPI.

## 2. Objectifs

- **[Hugues]** Les nouvelles ventes de NEO Continuité, de l'Évaluation de reprise et de Léo passent par Helcim. Les abonnements en cours restent sur Stripe et rien ne change pour eux.
- **[Hugues]** « Modifier » et « Annuler tout de suite » fonctionnent comme aujourd'hui dès l'ouverture, avec le même calcul automatique.
- **[Hugues]** Le moteur de débit vit dans l'app NEO (Supabase de l'app), pas dans NEO KPI.
- **[Hugues]** Le module récurrent de Helcim n'est pas utilisé.
- **[Choix]** Le Suivi à la carte passe à Helcim en même temps que NEO Continuité.
- Une cliente Helcim vit la même chose qu'une cliente Stripe : mêmes forfaits, prix, taxes, accès, rencontres créditées, reçu QuickBooks et carte-cadeau.
- Un réglage par produit permet de revenir à l'ancien chemin pour les ventes suivantes, sans déploiement.

## 3. Hors objectifs

- Déplacer les cartes ou les abonnements Stripe existants.
- Le remboursement depuis l'app : il se fait dans le portail Helcim.
- Retirer Stripe. Les abonnements en cours y restent, et les prix NEO Continuité et leurs textes restent lus dans Stripe (`continuite-offre`), qui sert de catalogue.
- Passer de Léo mensuel à annuel depuis l'app : ça n'existe pas aujourd'hui.

## 4. Ce qui serait un échec, même si « ça marche »

- Une carte débitée deux fois pour le même mois ou la même balance.
- Une balance prélevée sans que le changement ou l'annulation soit appliqué, sans alerte.
- Un montant de balance différent de celui que Stripe aurait prélevé.
- Une cliente qui a payé et n'a pas son accès, sans que personne ne soit averti.
- Un paiement au résultat inconnu réessayé automatiquement.
- Un abonnement Stripe existant modifié, ou une cliente actuelle qui voit un écran différent.
- Le jeton de carte ou le `secretToken` Helcim envoyé au navigateur.

## 5. Approches considérées

- **A. Moteur dans l'app NEO. Retenue par Hugues.** L'accès, les rencontres et l'envoi à Make y sont déjà. En contrepartie, le code Helcim de NEO KPI est copié et adapté, et il y a deux tâches de débit à surveiller.
- **B. Moteur dans NEO KPI, qui avertit l'app.** La tâche de débit existe, mais elle gère un nombre fixe de versements. Elle crée ses propres reçus QuickBooks (risque de doublon avec Make), et une panne entre les deux applications laisserait une cliente payer sans accès. Écartée.
- **C. Module récurrent de Helcim.** Écartée par Hugues.

## 6. Contraintes

**Helcim** (constatées dans le code en production de NEO KPI et du site)
- Fenêtre HelcimPay.js : `purchase` débite et enregistre la carte, `verify` l'enregistre à 0 $. Une session vit 60 minutes.
- La fenêtre ne s'affiche que sur les domaines inscrits chez Helcim (www.neoperformance.ca), pas sur localhost ni sur les aperçus Netlify.
- Un refus arrive en HTTP 500 avec le statut `DECLINED`. Ce n'est pas une panne.
- La clé d'idempotence ne protège que 5 minutes. La vraie protection est la réservation en base (`en_cours`) avant l'appel.
- Un deuxième débit du même montant sur la même carte en moins de 5 minutes est refusé comme doublon.
- L'adresse d'un webhook ne peut pas contenir le mot « helcim ».
- Pas de compte de test : les essais se font en production, avec de petits montants.
- Le webhook Helcim du compte pointe déjà vers le site, qui ignore toute facture autre que `NEO-<id>`. Ce projet n'utilise pas de webhook, et ses numéros de facture commencent par `CONT-`, `CARTE-`, `EVAL-` ou `LEO-`.

**App NEO**
- Les règles de `CLAUDE.md` de l'app s'appliquent : une règle métier à un seul endroit, dates par `todayMontreal()`, tests vérifiés par mutation, livraison en deux temps, aucune fonction déployée depuis une branche qui ne contient pas `origin/main`, et c'est Hugues qui décide du moment.
- Une partie des clientes utilise une ancienne version mobile de l'app. Leurs écrans appellent `stripe-portal` et `continuite-abonnement`, qui doivent continuer de répondre dans le même format.
- Les contrats entre le site et l'app (`docs/continuite-api.md`, `docs/evaluation-reprise-api.md`) changent. C'est signalé ici, comme ils l'exigent (sections 8, 12 et 13).

## 7. Données (Supabase de l'app)

**`leo_subscriptions` reste l'état affiché partout.** Une vente Helcim y crée une ligne avec `stripe_subscription_id = 'hlc_<uuid>'` et `processeur = 'helcim'` (nouvelle colonne, `stripe` par défaut). Les écrans admin, l'alerte de double abonnement et l'état du membre la lisent donc sans nouvelle requête. Seuls des textes qui nomment Stripe sont à adapter selon le processeur : « Stripe réessaie » et « État Stripe : … » (`services/leoSubscriptionDisplay.ts`), « portail sécurisé Stripe » (`pages/client/LeoSubscriptionSection.tsx`) et « annuler celui qui est en trop dans Stripe » (`_shared/alerteDoubleAbonnement.ts`). `credit_kind` reste vide, comme pour les ventes Stripe actuelles.

**Nouvelles tables** (RLS active, aucune policy : lues et écrites par les fonctions serveur seulement)

| Table | Contenu |
|---|---|
| `helcim_abonnements` | Dossier, inscription, produit (`continuite`, `leo`), palier, durée, intervalle (mois, an), `price_id`, prix figé, date d'ancrage, fin prévue, métadonnées d'engagement et d'annulation (mêmes clés que dans Stripe), client et jeton de carte Helcim, marque, 4 derniers chiffres, expiration, vendeuse, statut |
| `helcim_echeances` | Un paiement à faire : abonnement, nature (`periode`, `balance`), rang ou clé de balance, date due, palier, durée, montants (avant taxes, rabais, TPS, TVQ, total), statut (`prevue`, `en_cours`, `payee`, `refusee`, `annulee`), essais, prochain essai, transaction, erreur, geste à appliquer et date d'application. Unique sur (abonnement, rang). Au plus une balance `en_cours`, ou payée sans geste appliqué, par abonnement |
| `helcim_sessions` | Une fenêtre ouverte : `checkoutToken`, `secretToken`, inscription ou abonnement, type (`purchase`, `verify`), motif (`continuite`, `a_la_carte`, `evaluation`, `leo`, `nouvelle_carte`), montants, métadonnées, transaction, confirmée le, vérifiée le, remboursée le, à rembourser |
| `helcim_liens` | Lien personnel vers une page du site : empreinte du jeton, abonnement, usage (`carte`, `annuler`), expiration |

**Contraintes à élargir :**
- `subscription_payments.source` et `client_engagements.source` acceptent `helcim`.
- `subscription_payments.kind` accepte `abonnement_leo` ; `type` accepte `balance` et `leo`.
- `continuite_inscriptions.type` accepte `leo`.
- Les contrôles `sub_%` et `in_%` de `continuite_demandes` et `continuite_retention` acceptent aussi `hlc_%`.

Dans `subscription_payments`, `serie = 'hlc_<uuid>'` et `stripe_invoice_id = 'hlc_<id de l'échéance ou de la session>'`. L'unicité qui empêche les doublons, ici et dans Make, continue de jouer. Les types TypeScript et les textes fixes `source: 'stripe'` des fonctions d'écriture sont élargis en conséquence.

**Un seul adaptateur [Choix].** Une fonction pure présente un abonnement Helcim sous la forme `StripeSubscriptionLike` que lisent déjà `toDisplay`, `engagementCourant`, `planAnnulation`, `moisRestants` et `origineChaine`. Les règles ne sont donc pas recopiées. L'ancrage est posé à midi UTC de la date civile, et les dates dues sont calculées par `ajouterMoisUtc`, la fonction qui sert déjà aux frontières d'engagement. Quand la date de paiement repart après une suspension, le début, les mois restants et la fin de l'engagement sont réécrits à partir du nouvel ancrage : sinon `rangFrontiere` ne retrouve plus l'engagement, et « Modifier » et « Annuler » échouent.

## 8. Vente de NEO Continuité et du Suivi à la carte

**Réglages (secrets Supabase) [Choix]**
- `VENTES_HELCIM` : liste des produits vendus par Helcim, parmi `continuite`, `a_la_carte`, `evaluation`, `leo`. Vide = tout reste comme aujourd'hui.
- `HELCIM_TESTEURS` : des courriels qui passent par Helcim même quand le produit n'est pas dans la liste.
- `HELCIM_MONTANT_TEST_CENTS` : montant total appliqué aux testeurs seulement. Un paiement de test n'est pas exporté à Make (`non_exporte`), sauf pour l'essai final.
- Le processeur est choisi à la vente et ne change plus. Retirer un produit de la liste n'arrête pas les abonnements Helcim déjà vendus.

**Changement du contrat avec le site**
- `continuite-checkout-public`, `-naturo` et `-carte` répondent soit `{ client_secret }` (Stripe, inchangé), soit `{ processeur: 'helcim', checkout_token, session_id: 'hlc_…' }`.
- `continuite-session` accepte aussi `hlc_…` et répond dans le même format.
- Deux nouveaux endpoints publics, communs à tous les produits : `paiement-confirmer` (réponse de la fenêtre) et `paiement-abandonner` (fenêtre fermée).
- Le site est livré en premier : il comprend les deux réponses avant que l'app n'envoie la nouvelle.

**Déroulement**
1. Les contrôles actuels ne bougent pas : Turnstile, limites, jeton naturo, double abonnement, semaine 15.
2. Montant : prix lu dans Stripe, taxes par `taxesSur` (TPS 5 % et TVQ 9,975 %, chacune arrondie au cent), déjà utilisée pour la balance. Un test compare le résultat aux factures Stripe pour les 9 prix.
3. Paiement immédiat : fenêtre `purchase`. Premier paiement à la semaine 15 : fenêtre `verify` à 0 $.
4. Le navigateur renvoie la réponse à `paiement-confirmer`. Le serveur vérifie le hash avec le `secretToken`, le statut, le montant et la devise. Une même session n'est confirmée qu'une fois.
5. Le dossier est relié ou créé par `relierInscription`, puis l'abonnement et sa première échéance sont créés, puis `enregistrerPaiement` donne l'accès et les rencontres, puis `exporterUnPaiement` avise Make. En semaine 15, `enregistrerDebutEssai` est appelé, comme aujourd'hui.
6. Le site envoie la cliente vers `/continuite/merci?session_id=hlc_…`.

**Fenêtre fermée après le paiement [Choix].** Une tâche passe toutes les 10 minutes sur les sessions non confirmées et cherche la transaction chez Helcim par code client. Trouvée : la vente est terminée normalement. Pour une fenêtre `verify` (semaine 15), elle cherche plutôt une carte enregistrée sur le client Helcim, créé avec un code propre à cette vente. NEO KPI ne fait pas ce deuxième cas : **[À vérifier]** au premier essai. Sans session ouverte, la tâche n'appelle pas Helcim. Elle vaut pour tous les produits.

**Deux paiements pour la même personne [Choix].** Avec Stripe, un nouveau lien naturo ferme l'ancienne fenêtre ; Helcim ne le permet pas. Deux protections :
- Avant d'ouvrir une fenêtre, l'app vérifie chez Helcim les sessions non confirmées du même courriel pour le même produit. Si un paiement y est trouvé, la vente est terminée et aucune nouvelle fenêtre ne s'ouvre.
- Si un deuxième paiement arrive quand même pour un dossier qui a déjà un abonnement vivant du même produit, il n'active rien et ne crée aucun débit futur. Il est marqué « à rembourser », avec une alerte Slack. L'équipe rembourse dans le portail Helcim.

**Suivi à la carte.** Fenêtre `purchase`, puis `enregistrerAchatCarte`. Aucun abonnement ni échéance n'est créé.

**Texte du site [Choix].** « Paiement sécurisé par Stripe. Ta carte n'est jamais conservée par NEO. » devient « Paiement sécurisé. Ta carte n'est jamais conservée par NEO. » : la phrase est vraie pour les deux processeurs, et la page ne connaît pas encore le processeur à ce moment-là. La page de remerciement ne parle plus de « reçu Stripe ». Le reçu de la cliente vient de QuickBooks (section 16).

## 9. Débit à la date de paiement

Nouvelle fonction `abonnements-debits`, chaque matin à 11 h UTC (6 h ou 7 h à Montréal), protégée par le secret des tâches planifiées. Elle passe avant la réconciliation existante de 13 h UTC et traite NEO Continuité (chaque mois) et Léo (chaque mois ou chaque année).

1. Si Helcim ne répond pas : aucun débit, alerte Slack, code 500.
2. Pour chaque abonnement actif, au plus une échéance due par passage.
3. L'échéance passe à `en_cours` par une mise à jour conditionnelle. Si la ligne n'est pas prise, on passe à la suivante.
4. Débit par jeton de carte, avec clé d'idempotence.
5. Résultat :

| Résultat | Effet |
|---|---|
| Approuvé | Échéance `payee` avec la transaction, puis accès, rencontres et Make. L'échéance suivante est créée. |
| Refusé | Statut « en retard », nouvel essai 3 jours plus tard. Au 1er refus : lien « nouvelle carte » à la cliente et alerte Slack. |
| Inconnu | L'échéance reste `en_cours`, jamais réessayée seule. Alerte Slack chaque matin jusqu'à ce que l'équipe la règle. |

- **Après un refus :** « Débiter maintenant » et une nouvelle carte suivent les mêmes étapes 3 à 5.
- **Dates :** toujours calculées depuis l'ancrage (le 31 donne le 28 ou le 30, puis revient au 31). Un essai réussi au jour 3 ou 6 ne déplace pas les dates suivantes.
- **Après l'engagement :** l'abonnement continue au mois, au même prix, comme aujourd'hui.
- **Accès NEO Continuité :** la règle ne change pas (1 mois + 7 jours de grâce). Les essais des jours 0, 3 et 6 tombent dans la grâce.
- **Accès Léo :** la règle ne change pas (1 ou 12 mois par paiement, sans grâce). Après un refus, Léo s'éteint à la fin de la période payée et revient dès que le paiement passe.
- **Débit réussi mais écriture ratée :** l'échéance `payee` sans paiement enregistré est reprise au passage suivant, sans nouveau débit.
- **Trace :** chaque passage écrit un compte rendu en base. Le balayage existant de 13 h UTC vérifie que `abonnements-debits` est passée ce jour-là ; sinon, il alerte sur Slack. C'est un ajout : le chien de garde actuel relance le balayage, mais n'alerte pas.

**Après 3 refus [Hugues] : l'abonnement est suspendu.**
- NEO ne débite plus et aucune nouvelle période ne s'accumule. L'accès s'éteint selon la règle du produit.
- **Nouvelle carte :** la période impayée est débitée et la date de paiement repart de ce jour. La fin d'engagement recule d'autant : la cliente paie le même nombre de mois au total. L'origine de la chaîne d'engagement ne bouge pas, pour que les mois déjà payés comptent encore dans une balance.
- **Sans engagement (dont Léo) :** la cliente peut annuler tout de suite, et la période impayée est effacée. Le bouton est sur la page `/abonnement/carte`, où mène « Gérer » : l'écran « Paiement en échec » de l'app n'a pas de bouton « Annuler », et les règles actuelles refusent d'annuler un abonnement en retard. Sans nouvelle carte après 30 jours, l'abonnement se ferme seul.
- **Avec engagement :** rien ne se ferme seul. Une demande d'annulation est transmise à l'équipe, qui décide.
- **Nouvel achat de NEO Continuité pendant la suspension :** refusé par un lien naturo, comme aujourd'hui pour un abonnement vivant. La page publique ne lit aucun dossier (décision de Hugues du 2026-10-08) : l'achat y passe, puis il est marqué « à rembourser » (section 8). Une fois l'abonnement fermé, la cliente peut racheter.
- Dans `leo_subscriptions` : `past_due` pendant les essais, `unpaid` en suspension, `canceled` à la fermeture.

## 10. « Modifier », « Annuler tout de suite » et l'offre à 50 %

**[Hugues]** Même fonctionnement qu'aujourd'hui, calcul automatique compris.

**Le calcul ne change pas.** `balanceBris`, `planChangement`, `dureeSelonMois` et `taxesSur` ne dépendent pas de Stripe. Ils servent tels quels, avec la même grille (`continuite_grille`), le même plafond et le même interrupteur (`continuite_reglages`). Une seule chose change : les mois payés sont lus dans `helcim_echeances` au lieu des factures Stripe. Un mois à 50 % compte comme un mois payé ; un début d'essai à 0 $ et une balance ne comptent pas.

**Les écrans ne changent pas.** `continuite-abonnement` reste l'adresse appelée. Si le dossier a un abonnement Helcim vivant, elle relaie la demande à `abonnement-membre` (section 14), qui répond dans le même format aux mêmes actions : `options`, `devis_bris`, `annuler_maintenant`, `accepter_retention`, `devis_changement`, `changer`. Les anciennes versions mobiles qui ont déjà ces écrans fonctionnent donc aussi.

**L'argent d'abord, le geste ensuite**, comme aujourd'hui :
1. La balance est recalculée. Si le total diffère de celui que la cliente a vu, rien n'est prélevé (`devis_change`).
2. Une échéance de nature `balance` est réservée en base, avec le geste à appliquer et la fin du mois payé à ce moment-là. Une seule balance non réglée ou non appliquée peut exister par abonnement : la clé actuelle (`cleBalance`) contient le jour et le montant, et ne bloquerait pas un deuxième débit le lendemain. Une balance refusée peut être réessayée le même jour.
3. Débit de la carte gardée, taxes comprises. Balance nulle : aucun débit.
4. Selon le résultat :

| Résultat | Effet |
|---|---|
| Approuvé | Échéance `payee`, puis le geste est appliqué dans une seule transaction en base. |
| Refusé | Rien n'est changé. Message « carte refusée », comme aujourd'hui. |
| Inconnu | Rien n'est changé pour l'instant. Alerte Slack. La cliente lit que le geste n'est pas possible pour le moment et qu'elle peut écrire à l'équipe : c'est le motif `statut`, déjà connu des anciennes versions. Un motif nouveau y afficherait « rien n'a été modifié, réessaie ». La nouvelle version précise « paiement en vérification ». Dès que l'équipe règle l'échéance comme payée, le geste s'applique seul. |
| Payé, geste raté | La tâche de 10 minutes applique le geste, sans nouveau débit. Alerte Slack. |

**Les gestes**
- **Changer de forfait :** nouveau palier, durée et prix à la prochaine échéance, sans prorata. L'engagement et l'origine de la chaîne sont posés par `metadataEngagementApres` et `origineApres`.
- **Annuler tout de suite :** fin à la fin du mois payé, plus aucun débit, pas de reprise possible.
- **Offre à 50 % :** une seule fois par cliente, à vie (verrou `continuite_retention`, existant). Le rabais s'applique à la prochaine échéance seulement, avant taxes.

Mêmes traces (`continuite_demandes`), mêmes tags GHL et mêmes messages Slack. Un geste est refusé si la prochaine échéance est en cours de débit. À l'inverse, tant qu'une balance est en vérification, ou payée sans que son geste soit appliqué, aucun débit mensuel ne part : une cliente qui a payé pour partir ne doit pas être débitée d'un mois de plus.

**Preuve d'équivalence.** Une série de cas (paliers, durées, mois faits, changements enchaînés, mois à 50 %) est passée dans les deux chemins, Stripe et Helcim. Les devis doivent être identiques au cent près.

## 11. Changer de carte

- Page du site `/abonnement/carte?t=<jeton>` : elle montre l'abonnement, les 4 derniers chiffres et le montant dû, puis ouvre une fenêtre `verify`. Elle vit sur le site parce que la fenêtre Helcim exige un domaine inscrit et doit aussi servir depuis l'app mobile. Elle sert à NEO Continuité et à Léo.
- La nouvelle carte remplace l'ancienne. S'il y a une échéance refusée, elle est débitée tout de suite.
- Deux chemins y mènent : le lien envoyé après un refus (30 jours) et « Gérer » dans l'app (15 minutes).
- **[Choix]** La page montre aussi les paiements passés, puisque « Gérer » donne aujourd'hui accès aux factures Stripe.
- **Avis à la cliente [Choix].** Le lien et le montant sont écrits dans sa fiche GHL, puis un tag déclenche un workflow GHL qui envoie le courriel. Le tag (`abonnement-paiement-refuse`) et les deux champs sont propres à l'app : ceux de NEO KPI sont effacés quand ses propres refus sont réglés, ce qui ferait perdre le lien à une cliente présente dans les deux. Le workflow est à créer dans GHL avant l'ouverture à toutes. Si l'envoi à GHL échoue, l'alerte Slack contient le nom de la cliente et demande de lui envoyer le lien à la main.

## 12. Évaluation de reprise

**[Hugues]** Elle passe à Helcim. Paiement unique de 99 $ plus taxes, puis réservation. Le parcours de la cliente ne change pas.

- `evaluation-reprise-checkout` garde ses contrôles (Turnstile, limites, contact GHL et naturo relus côté serveur) et ouvre une fenêtre `purchase`. Elle répond `{ client_secret }` ou `{ processeur: 'helcim', checkout_token, session_id: 'hlc_…' }`. La naturo et le contact sont gardés dans `helcim_sessions.metadonnees`, jamais envoyés au navigateur.
- `paiement-confirmer` enregistre l'achat (`enregistrerAchatEvaluation` : entente d'une rencontre et un mois de Léo), puis GHL (contact, lien de réservation, note, tag). Ces étapes sont aujourd'hui dans `cheminEvaluation` de `stripe-webhook`. Elles sont sorties dans un module partagé, appelé par les deux chemins.
- Le site envoie ensuite vers `/evaluation-reprise/reserver?session_id=hlc_…`.
- `evaluation-reprise-session`, `-creneaux` et `-reserver` lisent la session par une seule fonction, qui accepte `cs_…` (Stripe) et `hlc_…` (Helcim) et rend la même forme. Les ventes Stripe déjà faites restent réservables.
- **Remboursement.** Une évaluation remboursée, même en partie, ne peut plus être réservée. Avant d'afficher les créneaux et de réserver, l'app relit la transaction chez Helcim et note `remboursee_le`. **[À vérifier]** la forme exacte d'un remboursement dans l'API Helcim. Si Helcim ne répond pas, la réponse est un nouveau code, « réessaie dans un instant ». Aujourd'hui, une panne de Stripe affiche à tort « session invalide ».
- Make : même charge qu'aujourd'hui, envoyée à la réservation ou 72 h après le paiement. `invoice_id` vaut `hlc_…`.

## 13. Léo

**[Hugues]** Léo passe à Helcim : 29,99 $ par mois ou 279,99 $ par an, plus taxes.

**Aujourd'hui**, la page `/abonnement-leo` affiche deux formulaires GHL, qui créent l'abonnement dans Stripe. `stripe-webhook` donne ensuite l'accès, et un scénario Make distinct, déclenché par GHL, crée le reçu QuickBooks.

**Vente**
- La page garde son apparence, le choix mensuel ou annuel et la case de consentement. Quand Léo est dans `VENTES_HELCIM`, les deux formulaires GHL sont remplacés par les coordonnées, Turnstile et la fenêtre Helcim, comme pour NEO Continuité.
- Deux nouveaux endpoints : `leo-offre` (prix et processeur en vigueur) et `leo-checkout`. Si `leo-offre` ne répond pas, la page montre les formulaires GHL.
- Les deux prix sont dans un seul module de l'app. Un test les compare aux prix Stripe actuels.
- **Dossier exigé avant de payer [Choix].** Aujourd'hui, une cliente qui paie avec un autre courriel que celui de son compte NEO n'obtient pas son accès, et quelqu'un doit la rattacher à la main. `leo-checkout` vérifie donc le courriel avant d'ouvrir la fenêtre : aucun dossier, ou plusieurs, et rien n'est débité.
- **Abonnement déjà vivant [Choix].** La vente est aussi refusée si le dossier a déjà Léo ou NEO Continuité (qui comprend Léo), sur Stripe ou Helcim.
- **Vie privée [Hugues].** La page publique de NEO Continuité ne lit aucun dossier, pour ne rien révéler à qui tape le courriel d'une autre. Pour Léo, ces contrôles laissent deviner qu'un courriel est connu. Pour limiter ce risque, ils passent après Turnstile et les limites d'essais, et tous les refus affichent le même message : « Léo ne peut pas être activé avec ce courriel. Utilise celui de ton compte NEO ou écris-nous. »
- **Code promo [Choix].** La nouvelle page n'a pas de champ « code promo ». La promo LEO affichée sur le site est terminée depuis le 28 août 2026. Une future promo demandera un petit ajout.

**Effet d'un paiement.** L'écriture de l'entente `abonnement_leo` (chaînage de `leo_expires_on` compris) est sortie de `stripe-webhook` dans un module partagé, appelé par les deux chemins. L'accès donné est le même. Le paiement est écrit dans `subscription_payments` avec `compte = false`, et l'entente sans `source_payment_id` : sinon, la réconciliation créerait une entente NEO Continuité, et un passage à NEO Continuité retirerait 7 jours d'accès.

**Annulation.** Aujourd'hui, « Annuler » ouvre le tunnel Stripe, avec l'offre de 50 % sur la prochaine facture. Pour Helcim, il ouvre `/abonnement/annuler?t=<jeton>` sur le site : la même offre, puis la confirmation. L'annulation prend effet à la fin de la période payée. **[Choix]** L'offre est acceptable une fois par cliente, avec un verrou distinct de celui de NEO Continuité. Une cliente NEO Continuité sans engagement qui arrive sur cette page (anciennes versions) voit la même offre, avec le verrou de NEO Continuité.

**GHL [À vérifier avant de construire].** Les workflows GHL déclenchés par ces deux formulaires (tag, courriel de bienvenue, appel à Make) ne partiront plus. Il faut en faire la liste. L'app posera un tag qui déclenche les mêmes suites.

**Avis de renouvellement annuel [À vérifier].** Si Stripe envoie aujourd'hui un avis avant le renouvellement annuel, il faut le reproduire par GHL.

## 14. Écran d'abonnement de l'app

`stripe-portal` et `continuite-abonnement` restent les portes d'entrée, pour que les anciennes versions mobiles fonctionnent. Elles demandent d'abord à `abonnement-membre` si le dossier de la session a un abonnement Helcim vivant : elles ne peuvent pas le lire elles-mêmes, faute de clé de service. Sinon, ou si aucun produit n'a encore été vendu par Helcim, elles suivent le chemin Stripe actuel, inchangé. Si `abonnement-membre` ne répond pas, `status` montre l'abonnement Stripe s'il existe, et une erreur sinon, jamais « aucun abonnement ». Une cliente qui a les deux voit NEO Continuité, peu importe le processeur **[Choix]**, et l'équipe reçoit une alerte.

| Action de `stripe-portal` | Abonnement Helcim |
|---|---|
| `status` | Même format de réponse, par l'adaptateur (section 7). |
| `portal` / `manage` | Renvoie l'adresse de la page « nouvelle carte ». |
| `portal` / `cancel` | Engagement en cours : même refus qu'aujourd'hui (`engagement_en_cours`, avec la date). Sinon : adresse de `/abonnement/annuler`. |
| `annuler` | Même règle : fin de la période payée, ou fin de l'engagement. Aucune échéance à partir de cette date. Mêmes traces, tag GHL et Slack. |
| `resume` | Même règle (`canResume`). Retire la fin prévue et recrée la prochaine échéance. |
| `palier_inferieur` | Demande transmise à l'équipe, comme aujourd'hui. |

Ces deux fonctions n'ont volontairement aucune clé de service, et l'en-tête de `stripe-portal` demande d'en parler à Hugues avant d'en ajouter une. **[Choix]** On n'en ajoute pas : elles relaient la demande, avec la session de la cliente, à une nouvelle fonction `abonnement-membre`. Celle-ci détient la clé, revérifie la session et ne touche que l'abonnement de ce dossier.

## 15. Fiche admin

Il n'y a plus de tableau de bord Stripe pour ces clientes. La fiche de la cliente montre donc une carte « Abonnement Helcim », réservée aux admins, pour NEO Continuité et Léo :
- échéances, balances et statuts ;
- « Envoyer le lien nouvelle carte » ;
- « Débiter maintenant » (échéance refusée) ;
- « Régler » une échéance au résultat inconnu : payée, avec son numéro de transaction, ou non passée.

**[Choix]** Gestes que l'équipe fait aujourd'hui dans Stripe :
- « Changer le forfait » et « Annuler tout de suite » : même calcul automatique que la cliente. L'admin peut renoncer à la balance, avec une raison.
- « Annuler à la fin prévue » : même règle que la cliente.
- « Modifier le montant du prochain paiement » : pour un rabais ponctuel.

Chaque geste demande une confirmation et garde l'auteur, la date et la raison.

## 16. Make et comptabilité

**[Hugues]** Chaque paiement Helcim crée automatiquement son reçu dans QuickBooks, balances comprises. Personne n'a de reçu à faire à la main.

**Constaté dans Make le 2026-12-22.** Le scénario « NEO Continuité — Paiements → QuickBooks » reçoit chaque paiement de l'app, crée le reçu de vente dans QuickBooks, puis demande à QuickBooks de l'envoyer par courriel à la cliente. Il ne lit rien chez Stripe : il servira donc aussi à Helcim. L'article est choisi selon le palier.

- **NEO Continuité, à la carte et évaluation :** aucun changement. L'app ajoute seulement un champ `processeur` pour Helcim.
- **Cliente absente de QuickBooks [Choix] :** aujourd'hui, le scénario ne crée aucun reçu et demande sur Slack de le faire à la main. Une branche est à ajouter : créer la fiche client, puis le reçu, comme le fait déjà le scénario Léo. Un message Slack signale la fiche créée, pour repérer un doublon. Si QuickBooks refuse la fiche (nom déjà pris), l'alerte actuelle reste.
- **Balance [Hugues] :** l'app n'envoie pas à Make les balances payées aujourd'hui dans Stripe. Une balance sera enregistrée (`type = balance`, sans rencontre ni accès) et envoyée, qu'elle soit payée par Helcim ou, pour les clientes actuelles, par Stripe. Le scénario crée alors le reçu avec l'article du forfait **[Choix]**. Une seule condition est à y ajouter : pas de carte-cadeau pour une balance.
- **Léo [Choix] :** l'app envoie chaque paiement, renouvellements compris, à ce même scénario, avec `type = leo` et le nom exact de l'article QuickBooks dans `prix_nom`. La recherche d'article est à compléter pour ce type. Pas de carte-cadeau, puisqu'elle dépend du palier. Le scénario Léo actuel reste pour les ventes par GHL.
- **Compte de dépôt [Hugues, 2026-12-22] :** le même qu'aujourd'hui. Les reçus Helcim utilisent le mode de paiement et le compte de dépôt fixes déjà en place dans le scénario.
- Les routes Make sont ajoutées avant d'ouvrir le produit concerné. Un type inconnu du scénario ne doit jamais tomber dans une route existante.

## 17. Étapes

Tout fait partie du même projet. La construction se fait en quatre lots, chacun livré avec son réglage fermé.

| Lot | Contenu | Ouverture |
|---|---|---|
| 1 | Socle Helcim, vente NEO Continuité et à la carte, débit, refus, nouvelle carte, annulation à la fin prévue, fiche admin | Testeurs seulement |
| 2 | « Modifier », « Annuler tout de suite », offre à 50 %, reçus des balances (Helcim et Stripe) | **NEO Continuité et à la carte ouvrent à toutes après ce lot, pas avant** |
| 3 | Évaluation de reprise | À la fin du lot |
| 4 | Léo : page, débit mensuel et annuel, annulation, Make | À la fin du lot |

**Pour chaque lot**
1. Migrations (ajouts seulement).
2. Site : lit les deux réponses, nouvelles pages.
3. Fonctions de l'app, réglage fermé. Rien ne change pour les clientes.
4. Essais avec le courriel de Hugues, qui tape sa carte lui-même : paiement immédiat, semaine 15, débit du matin, refus, nouvelle carte, onglet fermé, annulation, reprise, changement de forfait avec et sans balance, bris, offre à 50 %, réservation, app mobile.
5. Un essai final exporté à Make : reçu, carte-cadeau, tags. Puis nettoyage.
6. Hugues ajoute le produit à `VENTES_HELCIM`. Le premier renouvellement réel est surveillé.

**Retour arrière :** retirer le produit de `VENTES_HELCIM`. La tâche de débit et les écrans doivent rester en place tant qu'un abonnement Helcim est vivant.

**À fournir par Hugues**, qui pose lui-même les jetons dans les secrets Supabase :
- Jeton serveur : General Read/Write, Settings Read, Transaction Admin.
- Jeton HelcimPay : Positive Transaction, avec les domaines `https://www.neoperformance.ca` et `https://neoperformance.ca`.
- Le workflow GHL de carte refusée (section 11).
- Lot 4 : la liste des workflows GHL liés aux deux formulaires Léo (section 13).

## 18. Tests

- Règles pures : dates (31 du mois, année bissextile, changement d'heure), taxes, choix du processeur, essais, suspension et reprise, fin d'engagement, annulation.
- Débit : approuvé, refusé, inconnu, deux passages simultanés, écriture ratée après un débit réussi, périodes d'un mois et d'un an.
- Balance : équivalence Stripe et Helcim (section 10), double clic, total changé, refus, résultat inconnu puis réglé, geste raté puis repris, geste pendant un débit, débit mensuel retenu pendant une balance, deuxième demande le lendemain, bris après une suspension.
- Suspension : nouvelle carte (engagement encore lisible après), annulation, fermeture à 30 jours, nouvel achat.
- Deuxième paiement d'une même personne : rien n'est activé, « à rembourser ».
- Confirmation : hash invalide, accents dans le nom, mauvais montant, double confirmation, confirmation et rattrapage simultanés.
- Évaluation : sessions `cs_…` et `hlc_…`, remboursement, double réservation.
- Léo : courriel sans dossier, abonnement déjà vivant, même message pour tous les refus, réconciliation sans effet, même accès que par Stripe, offre à 50 % acceptée une seule fois.
- Non-régression : tous les tests Stripe actuels passent, et une cliente Stripe reçoit exactement les mêmes réponses.
- Chaque règle critique est vérifiée par mutation, selon `CLAUDE.md` de l'app.

## 19. Laissé au constructeur

Découpage des fichiers, noms internes, forme exacte des migrations, présentation de la carte admin et des pages « nouvelle carte » et « annuler » (dans le style existant), textes des alertes Slack.

Code de référence, à lire sur `origin/main` : NEO KPI (`_shared/helcim.ts`, `helcimHash.js`, `helcimFormat.js`, `prelevement.js`, `terminalHelcim.ts`, `paiementRefuseGhl.ts`), le site (`components/checkout/HelcimCheckout.tsx`, `components/evaluation-reprise/Paiement.tsx`, `views/AbonnementLeo.tsx`) et l'app (`_shared/continuite*.ts`, `_shared/evaluationReprise.ts`, `stripe-webhook`, `stripe-portal`, `continuite-abonnement`).
