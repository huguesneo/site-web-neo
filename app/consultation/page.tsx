import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Consultation from '@/views/Consultation';

export const metadata: Metadata = pageMetadata({
  title: 'Naturopathe à Brossard : rencontre découverte gratuite',
  description: 'Rencontre découverte gratuite de 45 minutes avec une naturopathe, à Brossard ou en ligne. On fait le point sur ton métabolisme et tes objectifs.',
  path: '/consultation',
});

export default function Page() {
  return <Consultation />;
}
