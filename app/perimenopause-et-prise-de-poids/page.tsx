import type { Metadata } from 'next';
import PagePilier from '@/components/seo/PagePilier';
import { pageMetadata } from '@/lib/seo';
import { PERIMENOPAUSE } from '@/data/pagesPiliers';

// Liste des articles lue dans Sanity : rafraîchie toutes les 10 minutes.
export const revalidate = 600;

export const metadata: Metadata = pageMetadata(PERIMENOPAUSE);

export default function Page() {
  return <PagePilier pilier={PERIMENOPAUSE} />;
}
