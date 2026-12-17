import { NextResponse } from 'next/server';
import { resolveProvider } from '../../../../lib/payments/provider';

/** Renvoie le fournisseur de paiement actif (interrupteur PAYMENT_PROVIDER). */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    { provider: resolveProvider(process.env.PAYMENT_PROVIDER) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
