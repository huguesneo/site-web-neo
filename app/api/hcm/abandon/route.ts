import { NextRequest, NextResponse } from 'next/server';
import { cancelOrderWithNote } from '../../../../lib/order-notes';
import { readOrder } from '../../../../lib/payments/finalize';
import { numeroDuHub } from '../../../../lib/boutique/commandes';
import { abandonnerHub } from '../../../../lib/boutique/helcim-hub';
import { HELCIM_META, isPaidOrder, readMeta } from '../../../../lib/helcim/order';

/**
 * Le client a fermé la fenêtre Helcim sans payer : on annule la commande encore
 * en attente (libère le code promo) pour qu'il puisse réessayer. Une commande
 * payée n'est jamais touchée ; si un paiement arrive quand même, le webhook la
 * remet payée avec une alerte.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: { orderId?: string | number; checkoutToken?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ cancelled: false }, { status: 400 }); }
  const { orderId, checkoutToken } = body;
  if (!orderId) return NextResponse.json({ cancelled: false }, { status: 400 });
  const duHub = numeroDuHub(orderId);
  if (duHub) return abandonnerHub(duHub, checkoutToken);
  const order = await readOrder(orderId);
  if (!order) return NextResponse.json({ cancelled: false });
  // Paiement déjà appliqué (ex. par le webhook) : le front affiche le succès.
  if (isPaidOrder(order)) return NextResponse.json({ cancelled: false, paid: true });
  // Seul le navigateur qui a ouvert la session (il connaît le checkoutToken) peut annuler.
  const own = (order as { payment_method?: string }).payment_method === 'helcim'
    && !!checkoutToken && readMeta(order, HELCIM_META.checkout) === checkoutToken;
  if (!own || order.status !== 'pending') return NextResponse.json({ cancelled: false });
  await cancelOrderWithNote(orderId, 'Paiement Helcim abandonné (fenêtre fermée sans paiement). Commande annulée automatiquement ; le client peut réessayer.');
  return NextResponse.json({ cancelled: true });
}
