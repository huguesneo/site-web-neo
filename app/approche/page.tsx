import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Approach from '@/views/Approach';

export const metadata: Metadata = pageMetadata({
  title: "Perte de poids et naturopathie : l'approche NEO",
  description: 'Perte de poids après 35 ans : une approche naturopathique qui cible cortisol, digestion et hormones, à Brossard ou en ligne. Programme de 15 semaines.',
  path: '/approche',
});

export default function Page() {
  return <Approach />;
}
