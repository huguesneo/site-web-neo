import { NextRequest, NextResponse } from 'next/server';
import { addOrderNote, cancelOrderWithNote } from '../../../../lib/order-notes';
import { expectedCardCents, finalizePaidOrder, readOrder } from '../../../../lib/payments/finalize';
import { getStripe, STRIPE_SITE_TAG } from '../../../../lib/stripe/server';

/**
 * Appelée par le navigateur après sa tentative de paiement. Ne croit jamais le
 * navigateur : relit l'intention chez Stripe, puis finalise (payé) ou annule (refus).
 */
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  let body: { orderId?: string | number; paymentIntentId?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 }); }
  const { orderId, paymentIntentId } = body;
  if (!orderId || !paymentIntentId) return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 });

  try {
    const stripe = getStripe();
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId);
    const order = await readOrder(orderId);
    if (!order) return NextResponse.json({ error: 'Commande introuvable.' }, { status: 404 });

    if (pi.metadata?.orderId !== String(orderId) || pi.metadata?.site !== STRIPE_SITE_TAG
        || pi.currency !== 'cad' || pi.amount !== expectedCardCents(order)) {
      console.error(`[STRIPE] Paiement ${pi.id} ne correspond pas à la commande #${orderId}.`);
      return NextResponse.json({ error: 'Ce paiement ne correspond pas à la commande.' }, { status: 400 });
    }

    if (pi.status === 'succeeded') {
      await finalizePaidOrder({ orderId, order, transactionId: pi.id, providerLabel: 'Stripe', amountCents: pi.amount });
      return NextResponse.json({ approved: true, paymentId: pi.id, amount: pi.amount });
    }

    if (pi.status === 'requires_payment_method' && pi.last_payment_error) {
      const msg = 'Ta carte a été refusée. Vérifie les informations ou essaie une autre carte.';
      await stripe.paymentIntents.cancel(pi.id).catch(() => { /* déjà fermée */ });
      // Libère le code promo : WooCommerce l'a inscrit dès la création de la commande.
      if (order.status === 'pending') {
        await cancelOrderWithNote(
          orderId,
          `Paiement Stripe refusé (${(pi.amount / 100).toFixed(2)} $) : « ${pi.last_payment_error.message ?? 'refusé'} ». Commande annulée automatiquement ; le client peut réessayer.`,
        );
      }
      return NextResponse.json({ approved: false, error: msg }, { status: 402 });
    }

    // processing, requires_action… : état ambigu, on ne touche à rien.
    await addOrderNote(orderId, `Paiement Stripe en attente (${pi.status}) : vérifier dans Stripe avant toute action.`);
    return NextResponse.json({ approved: false, pending: true, error: 'Ton paiement est en cours de traitement. Tu recevras un courriel de confirmation.' }, { status: 202 });
  } catch (e) {
    console.error(`[STRIPE] Confirmation échouée — commande #${orderId} —`, e instanceof Error ? e.message : e);
    return NextResponse.json(
      { error: 'Le paiement n’a pas pu être confirmé à cause d’une erreur technique. Pour éviter un double paiement, écris-nous à info@neoperformance.ca avant de réessayer.' },
      { status: 502 },
    );
  }
}
