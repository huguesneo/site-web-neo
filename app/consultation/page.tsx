import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Consultation from '@/views/Consultation';

export const metadata: Metadata = pageMetadata({
  title: 'Naturopathe à Brossard : rencontre découverte gratuite',
  description: 'Rencontre découverte gratuite de 45 minutes, en ligne, avec une naturopathe de notre clinique de Brossard. On fait le point sur ton métabolisme.',
  path: '/consultation',
});

export default function Page() {
  return <Consultation />;
}
