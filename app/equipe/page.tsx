import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Team from '@/views/Team';

export const metadata: Metadata = pageMetadata({
  title: "Naturopathes à Brossard : l'équipe NEO Performance",
  description: "Rencontre l'équipe de naturopathes de NEO Performance à Brossard : métabolisme, hormones, digestion et perte de poids, en clinique ou en ligne.",
  path: '/equipe',
});

export default function Page() {
  return <Team />;
}
