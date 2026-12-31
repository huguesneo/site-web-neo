import { NextRequest, NextResponse } from 'next/server';
import { demanderDevis, versLeHub, type DemandeSite } from '../../../../lib/boutique/commandes';
import { verifyIsClient } from '../../../../lib/boutique/session';

/**
 * Le vrai prix du panier avant de payer, calculé par NEO Hub (taxes de la province,
 * livraison, rabais). Ne crée rien. `devis: null` : la page garde son estimation ;
 * `erreur` : le Hub a refusé, la phrase se montre à la cliente.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: DemandeSite & { accessToken?: string | null };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 }); }
  if (!versLeHub(body?.billing?.email)) return NextResponse.json({ devis: null });
  const r = await demanderDevis(body, await verifyIsClient(body.accessToken));
  if (r?.type !== 'ok') return NextResponse.json({ devis: null, ...(r?.type === 'refus' ? { erreur: r.erreur } : {}) });
  const { sous_total_cents, rabais, livraison_cents, taxes, total_cents, code, carte_cents, a_payer_cents } = r;
  return NextResponse.json({ devis: { sous_total_cents, rabais, livraison_cents, taxes, total_cents, code, carte_cents, a_payer_cents } });
}
