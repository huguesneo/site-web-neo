import { NextRequest, NextResponse } from 'next/server';
import { getAuthoritativeOrder, prepareGiftCard } from '../../../../lib/payments/finalize';
import { cardAmountCents } from '../../../../lib/payments/amounts';
import { readGiftCardMeta } from '../../../../lib/gift-card';
import { getHelcim, HelcimError, invoiceFor } from '../../../../lib/helcim/server';
import { customerRequestFor, HELCIM_META, readMeta, writeMeta } from '../../../../lib/helcim/order';

/**
 * Ouvre une session HelcimPay.js pour une commande. Le montant vient de
 * WooCommerce (total − carte-cadeau), jamais du navigateur. Le secretToken
 * reste sur la commande (méta privée) et n'est jamais renvoyé au navigateur.
 * Route « hcm » : une URL de webhook Helcim ne peut pas contenir « helcim ».
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NEO_BRAND_COLOR = '00BBB1'; // --color-neo (index.css)

export async function POST(req: NextRequest) {
  if (!process.env.WC_URL || !process.env.WC_KEY || !process.env.WC_SECRET) {
    return NextResponse.json({ error: 'Configuration WooCommerce manquante côté serveur.' }, { status: 500 });
  }
  let body: { orderId?: string | number };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 }); }
  const { orderId } = body;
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

  // Seulement une commande Helcim en attente, et une seule session par commande :
  // un tiers ne peut pas écraser le secret d'un paiement en cours.
  if ((order as { payment_method?: string }).payment_method !== 'helcim' || order.status !== 'pending') {
    return NextResponse.json({ error: 'Cette commande ne peut pas être payée par Helcim.' }, { status: 400 });
  }
  if (readMeta(order, HELCIM_META.checkout)) {
    return NextResponse.json({ error: 'Un paiement est déjà ouvert pour cette commande. Recharge la page pour recommencer.' }, { status: 409 });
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

  const dollars = Math.round(amt.cents) / 100;
  const billing = (order as { billing?: { first_name?: string; last_name?: string } }).billing ?? {};
  const contactName = `${billing.first_name ?? ''} ${billing.last_name ?? ''}`.trim() || `Client commande #${orderId}`;

  try {
    const base = {
      paymentType: 'purchase',
      amount: dollars,
      currency: 'CAD',
      paymentMethod: 'cc',
      language: 'fr',
      confirmationScreen: false,
      customStyling: { appearance: 'light', brandColor: NEO_BRAND_COLOR, cornerRadius: 'rounded' },
      invoiceRequest: {
        invoiceNumber: invoiceFor(orderId),
        contactName,
        lineItems: [{ description: `Commande NEO #${orderId}`, quantity: 1, price: dollars, total: dollars }],
      },
    };
    // Adresse de facturation déjà saisie au Checkout : la fenêtre Helcim arrive
    // préremplie. Si Helcim refuse ce client (4xx), on rouvre sans adresse :
    // le client la retapera, mais le paiement n'est jamais bloqué pour ça.
    const customerRequest = customerRequestFor(order as { billing?: Record<string, unknown> }, orderId);
    let session: { checkoutToken: string; secretToken: string };
    if (customerRequest) {
      try {
        session = await getHelcim().initialize({ ...base, customerRequest });
      } catch (e) {
        if (!(e instanceof HelcimError && e.status >= 400 && e.status < 500)) throw e;
        console.warn(`[HELCIM] Adresse refusée par Helcim, ouverture sans adresse — commande #${orderId} —`, e.message);
        session = await getHelcim().initialize(base);
      }
    } else {
      session = await getHelcim().initialize(base);
    }
    const saved = await writeMeta(orderId, {
      [HELCIM_META.secret]: session.secretToken,
      [HELCIM_META.checkout]: session.checkoutToken,
      [HELCIM_META.cents]: String(amt.cents),
    });
    if (!saved) throw new Error('métas Helcim non enregistrées sur la commande');
    return NextResponse.json({ checkoutToken: session.checkoutToken, amountCents: amt.cents });
  } catch (e) {
    console.error(`[HELCIM] Ouverture du paiement échouée — commande #${orderId} —`, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Le paiement n’a pas pu être lancé. Aucun montant n’a été prélevé : réessaie dans un instant.' }, { status: 502 });
  }
}
