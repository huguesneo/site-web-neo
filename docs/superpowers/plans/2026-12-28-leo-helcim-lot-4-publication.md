# Léo sur Helcim : publication et retour arrière

**Oui de Hugues le 2026-12-28 pour les étapes 1 à 3** (« alors go »). Il fera son essai en direct, sans `HELCIM_TESTEURS` : Léo ouvert dans `VENTES_HELCIM` juste avant.

**Étape 1 (Make) appliquée le 2026-12-28 à 12:54 UTC.** Description : deux `if` collés, sans `+`. Valeurs d'avant : `~/NEO/dev/rollback-helcim-lot-4/make-4964093-avant.md`.

## Étape 1 : Make, scénario 4964093 « NEO Continuité — Paiements → QuickBooks »

Lu le 2026-12-28 (dernière modification : 2026-12-25 11:57 UTC). Relire le scénario juste avant d'appliquer. Aucun effet tant qu'aucun paiement `type = leo` n'arrive. Le scénario 4882941 « NEO — Achat abonnement Léo » ne change pas : il sert aux abonnées Stripe.

| Module | Champ | Avant | Après |
|---|---|---|---|
| 8 | valeur du filtre `Name` | `{{if(1.type = "a_la_carte"; …)}}` | `{{if(1.type = "leo"; 1.prix_nom; if(1.type = "a_la_carte"; …))}}` (le reste identique) |
| 13 et 35 | `Line[1].Description` | `{{9.array[1].Name}} — {{1.prix_nom}}` | `{{9.array[1].Name}}{{if(1.type = "leo"; emptystring; " — " + 1.prix_nom)}}` : évite « Abonnement Léo mensuel — Abonnement Léo mensuel » sur le reçu |
| 13 et 35 | `PrivateNote`, le premier mot | `if(evaluation_reprise ; "Évaluation de reprise" ; "Continuité")` | `if(1.type = "leo"; "Léo"; …)` |
| 14 | texte Slack | liste des noms d'articles | ajouter « Abonnement Léo mensuel » et « Abonnement Léo annuel » |
| 41 | texte Slack | « (NEO Continuité) » | selon le type : « (Léo) » |

La concaténation de Make s'écrit en collant les morceaux, pas avec `+` : vérifier la description sur le premier vrai reçu.

La carte-cadeau (15) et les tags (30, 31) exigent un palier Continuité : Léo n'y passe pas.

**Retour arrière :** remettre les valeurs « Avant » (ou l'historique des versions de Make).

## Étape 2 : le site

Fusion de la branche `claude/helcim-lot-4` : Netlify publie `main`. Sans effet visible tant que `leo-offre` n'existe pas ou répond `stripe` : la page garde les formulaires GHL.

**Retour arrière :** annuler la fusion.

## Étape 3 : les fonctions de l'app

Aucune migration. Avant : comparer chaque fonction en ligne à `main`, garder une copie. La liste et les commandes sont dans la fiche de livraison du dépôt de l'app.

## Étape 4 : l'essai réel (Hugues)

Courriel dans `HELCIM_TESTEURS`, avec un seul dossier NEO et un compte, sans Léo ni NEO Continuité actif : `hugues.pugliese1@gmail.com` convient (vérifié le 2026-12-28). Page : `/abonnement-leo?essai=1`. Paiement réel de 34,48 $, remboursé ensuite dans Helcim.

## Étape 5 : l'ouverture

**Avant d'ouvrir :** relire dans GHL le courriel déclenché par le tag `abonnement-paiement-refuse`. Il part aussi pour Léo : il ne doit pas parler seulement de NEO Continuité. L'API de GHL ne montre pas ce texte.

Hugues ajoute `leo` à `VENTES_HELCIM`. **Retour arrière :** le retirer ; les abonnements Helcim déjà vendus continuent d'être débités.
