import { NextRequest, NextResponse } from 'next/server';
import { cancelOrderWithNote } from '../../../../lib/order-notes';
import { readOrder } from '../../../../lib/payments/finalize';
import { isPaidOrder } from '../../../../lib/helcim/order';

/**
 * Le client a fermé la fenêtre Helcim sans payer : on annule la commande encore
 * en attente (libère le code promo) pour qu'il puisse réessayer. Une commande
 * payée n'est jamais touchée ; si un paiement arrive quand même, le webhook la
 * remet payée avec une alerte.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: { orderId?: string | number };
  try { body = await req.json(); } catch { return NextResponse.json({ cancelled: false }, { status: 400 }); }
  const { orderId } = body;
  if (!orderId) return NextResponse.json({ cancelled: false }, { status: 400 });
  const order = await readOrder(orderId);
  if (!order || isPaidOrder(order) || order.status !== 'pending') return NextResponse.json({ cancelled: false });
  await cancelOrderWithNote(orderId, 'Paiement Helcim abandonné (fenêtre fermée sans paiement). Commande annulée automatiquement ; le client peut réessayer.');
  return NextResponse.json({ cancelled: true });
}
