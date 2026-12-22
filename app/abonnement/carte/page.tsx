import type { Metadata } from 'next';
import AbonnementCarte from '@/views/AbonnementCarte';

/*
  Page privée, ouverte par un lien personnel (?t=<jeton>) envoyé après un
  paiement refusé ou depuis l'app. Jamais indexée, absente du sitemap.

  Le jeton vaut accès à l'abonnement. Ne rien charger ici qui lirait l'adresse
  (mesure d'audience, pixel, clavardage) : voir SiteChrome, et l'en-tête
  Referrer-Policy dans next.config.ts. La page est statique : `t` n'est lu que
  dans le navigateur, jamais ici.
*/
export const metadata: Metadata = {
  title: 'Ton abonnement',
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function Page() {
  return <AbonnementCarte />;
}
