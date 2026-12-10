import type { Metadata } from 'next';
import PageContenu from '@/components/seo/PageContenu';
import { pageMetadata } from '@/lib/seo';
import { NATUROPATHE_RIVE_SUD } from '@/data/pagesSeo';

export const metadata: Metadata = pageMetadata(NATUROPATHE_RIVE_SUD);

export default function Page() {
  return <PageContenu contenu={NATUROPATHE_RIVE_SUD} />;
}
