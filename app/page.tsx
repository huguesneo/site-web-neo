import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Home from '@/views/Home';

export const metadata: Metadata = pageMetadata({
  title: 'Naturopathe à Brossard et en ligne | NEO Performance',
  description: 'Naturopathe à Brossard et en ligne partout au Québec. Perte de poids, cortisol, hormones et digestion : un accompagnement fondé sur ta biochimie.',
  path: '/',
});

export default function Page() {
  return <Home />;
}
