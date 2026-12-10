import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Contact from '@/views/Contact';

export const metadata: Metadata = pageMetadata({
  title: 'Naturopathe Brossard : nous joindre | NEO Performance',
  description: 'Clinique de naturopathie au 7005 boul. Taschereau, Brossard. Téléphone : 450 486-4006. Lundi au jeudi de 8 h à 17 h, vendredi de 8 h à 12 h.',
  path: '/contact',
});

export default function Page() {
  return <Contact />;
}
