import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';

/**
 * NEO Hub vient de changer un produit (stock, prix, fiche, photo) : la boutique se
 * relit à la prochaine visite. Un produit paraît dans la grille, les catégories et le
 * plan du site : on rafraîchit tout le catalogue, pas seulement sa page.
 */
export const runtime = 'nodejs';

const empreinte = (s: string) => createHash('sha256').update(s).digest();

export async function POST(req: Request) {
  const attendue = process.env.BOUTIQUE_CLE_RAFRAICHIR;
  const recue = req.headers.get('x-boutique-cle');
  if (!attendue || !recue || !timingSafeEqual(empreinte(recue), empreinte(attendue))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  revalidateTag('boutique');
  revalidatePath('/boutique', 'layout');
  revalidatePath('/api/products'); // lue par Léo
  revalidatePath('/sitemap.xml');
  return NextResponse.json({ ok: true });
}
