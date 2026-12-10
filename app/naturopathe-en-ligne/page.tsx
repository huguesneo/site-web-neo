import type { Metadata } from 'next';
import PageContenu from '@/components/seo/PageContenu';
import { pageMetadata } from '@/lib/seo';
import { NATUROPATHE_EN_LIGNE } from '@/data/pagesSeo';

export const metadata: Metadata = pageMetadata(NATUROPATHE_EN_LIGNE);

export default function Page() {
  return <PageContenu contenu={NATUROPATHE_EN_LIGNE} />;
}
