import { NextResponse } from 'next/server';
import { modeCommandes } from '../../../../lib/boutique/commandes';
import { resolveProvider } from '../../../../lib/payments/provider';

/** Le fournisseur de paiement actif (PAYMENT_PROVIDER), et si la page doit demander le vrai prix à NEO Hub. */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    { provider: resolveProvider(process.env.PAYMENT_PROVIDER), devis: modeCommandes() !== 'woo' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
