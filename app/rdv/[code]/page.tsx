import type { Metadata } from 'next';
import Rdv from '@/views/Rdv';

// Page publique (lien unique envoyé par SMS), jamais indexée, absente du
// sitemap. no-referrer : le code ne fuit pas vers la page de déplacement GHL.
export const metadata: Metadata = {
  title: 'Ta rencontre découverte',
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
  referrer: 'no-referrer',
};

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <Rdv code={code} />;
}
