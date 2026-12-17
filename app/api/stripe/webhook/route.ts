import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { expectedCardCents, finalizePaidOrder, readOrder } from '../../../../lib/payments/finalize';
import { getStripe, STRIPE_SITE_TAG } from '../../../../lib/stripe/server';

/**
 * Filet de sécurité : si le client ferme l'onglet après avoir payé, Stripe
 * prévient ce webhook et la commande est quand même marquée payée.
 * Attend un court délai pour laisser la route /api/stripe/confirm passer d'abord
 * (la finalisation est de toute façon idempotente).
 */
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: 'Webhook non configuré.' }, { status: 500 });

  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(raw, req.headers.get('stripe-signature') ?? '', secret);
  } catch {
    return NextResponse.json({ error: 'Signature invalide.' }, { status: 400 });
  }
  if (event.type !== 'payment_intent.succeeded') return NextResponse.json({ received: true });

  const pi = event.data.object as Stripe.PaymentIntent;
  const orderId = pi.metadata?.orderId;
  if (!orderId || pi.metadata?.site !== STRIPE_SITE_TAG) return NextResponse.json({ received: true, ignored: true });

  try {
    await new Promise((r) => setTimeout(r, Number(process.env.STRIPE_WEBHOOK_GRACE_MS ?? 6000)));
    const order = await readOrder(orderId);
    if (!order) return NextResponse.json({ received: true, ignored: true });
    if (pi.currency !== 'cad' || pi.amount !== expectedCardCents(order)) {
      console.error(`[STRIPE] Webhook : paiement ${pi.id} ne correspond pas à la commande #${orderId}.`);
      return NextResponse.json({ received: true, ignored: true });
    }
    await finalizePaidOrder({ orderId, order, transactionId: pi.id, providerLabel: 'Stripe', amountCents: pi.amount });
    return NextResponse.json({ received: true });
  } catch (e) {
    console.error(`[STRIPE] Webhook échoué — commande #${orderId} —`, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Traitement échoué.' }, { status: 500 }); // Stripe réessaiera
  }
}
