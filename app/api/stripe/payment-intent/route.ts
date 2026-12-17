import { NextRequest, NextResponse } from 'next/server';
import { getAuthoritativeOrder, prepareGiftCard } from '../../../../lib/payments/finalize';
import { cardAmountCents } from '../../../../lib/payments/amounts';
import { readGiftCardMeta } from '../../../../lib/gift-card';
import { getStripe, STRIPE_SITE_TAG } from '../../../../lib/stripe/server';

/**
 * Crée l'intention de paiement Stripe d'une commande. Le montant vient de
 * WooCommerce (total − carte-cadeau), jamais du navigateur.
 */
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  if (!process.env.WC_URL || !process.env.WC_KEY || !process.env.WC_SECRET) {
    return NextResponse.json({ error: 'Configuration WooCommerce manquante côté serveur.' }, { status: 500 });
  }
  let body: { orderId?: string | number; customer?: { email?: string } };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 }); }
  const { orderId, customer } = body;
  if (orderId === undefined || orderId === null || orderId === '') {
    return NextResponse.json({ error: 'Commande manquante.' }, { status: 400 });
  }

  let totalCents: number;
  let order;
  try {
    ({ amountCents: totalCents, order } = await getAuthoritativeOrder(orderId));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Montant de commande indisponible.' }, { status: 400 });
  }

  const gc = readGiftCardMeta(order as { meta_data?: Array<{ key: string; value: unknown }> });
  const amt = cardAmountCents(totalCents, gc ? Math.round(gc.amount * 100) : 0);
  if ('error' in amt) {
    return NextResponse.json(
      {
        error: amt.error === 'sous_minimum'
          ? 'Il reste moins de 0,50 $ à payer par carte : retire un peu de ta carte-cadeau ou ajoute un article.'
          : 'Cette commande est entièrement couverte par la carte-cadeau.',
        code: amt.error,
      },
      { status: 400 },
    );
  }

  const prep = await prepareGiftCard(orderId, order, totalCents);
  if (prep.ok === false) return NextResponse.json({ error: prep.error }, { status: prep.status });

  try {
    const email = (customer?.email ?? '').trim();
    const pi = await getStripe().paymentIntents.create(
      {
        amount: amt.cents,
        currency: 'cad',
        // Cartes seulement, sans redirection : le client reste sur notre site.
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        metadata: { orderId: String(orderId), site: STRIPE_SITE_TAG },
        description: `Commande NEO #${orderId}`,
        ...(email ? { receipt_email: email } : {}),
      },
      { idempotencyKey: `order-${orderId}-${amt.cents}` },
    );
    return NextResponse.json({ clientSecret: pi.client_secret, paymentIntentId: pi.id, amountCents: amt.cents });
  } catch (e) {
    console.error(`[STRIPE] Création du paiement échouée — commande #${orderId} —`, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Le paiement n’a pas pu être lancé. Aucun montant n’a été prélevé : réessaie dans un instant.' }, { status: 502 });
  }
}
