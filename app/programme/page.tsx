import type { Metadata } from 'next';
import PageContenu from '@/components/seo/PageContenu';
import { pageMetadata } from '@/lib/seo';
import { PROGRAMME } from '@/data/pagesSeo';

export const metadata: Metadata = pageMetadata(PROGRAMME);

export default function Page() {
  return <PageContenu contenu={PROGRAMME} />;
}
