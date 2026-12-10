import type { Metadata } from 'next';
import PageContenu from '@/components/seo/PageContenu';
import { pageMetadata } from '@/lib/seo';
import { NATUROPATHE_MONTREAL } from '@/data/pagesSeo';

export const metadata: Metadata = pageMetadata(NATUROPATHE_MONTREAL);

export default function Page() {
  return <PageContenu contenu={NATUROPATHE_MONTREAL} />;
}
