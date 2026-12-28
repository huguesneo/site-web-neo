import { BASE_URL, poster } from '@/lib/continuite/api';
import type { Coordonnees } from '@/lib/continuite/types';
import { lireOffre, lireVente, type Formule, type OffreLeo, type SuiteVente } from './logique';
import './mock';

/*
  Appels à `leo-offre` et `leo-checkout` de l'app NEO. Les prix, les taxes et le
  droit d'acheter vivent dans l'app. Simulation locale : voir mock.ts.
*/

export const DELAI_OFFRE_MS = 5000;

/** Ne rejette jamais. `null` : en panne, illisible ou trop lente. */
export async function getOffre(delaiMs = DELAI_OFFRE_MS): Promise<OffreLeo | null> {
  const lire = async () => {
    const r = await fetch(`${BASE_URL}leo-offre`);
    return lireOffre({ statut: r.status, corps: (await r.json()) ?? {} });
  };
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  const tropLent = new Promise<null>((r) => {
    minuterie = setTimeout(() => r(null), delaiMs);
  });
  const offre = await Promise.race([lire().catch(() => null), tropLent]);
  clearTimeout(minuterie);
  return offre;
}

export async function vendre(requete: Coordonnees & { formule: Formule; turnstile_token: string }): Promise<SuiteVente> {
  return lireVente(await poster('leo-checkout', requete));
}
