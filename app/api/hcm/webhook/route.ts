import { NextRequest, NextResponse } from 'next/server';
import { addOrderNote } from '../../../../lib/order-notes';
import { reprendreCommandePayee } from '../../../../lib/boutique/paiement';
import { finalizePaidOrder, readOrder } from '../../../../lib/payments/finalize';
import { getHelcim, HelcimError, isApproved, orderIdFromInvoice, txCents, verifyWebhookSignature } from '../../../../lib/helcim/server';
import { numeroDuHub } from '../../../../lib/boutique/commandes';
import { webhookHub } from '../../../../lib/boutique/helcim-hub';
import { isPaidOrder, transactionMismatch } from '../../../../lib/helcim/order';

/**
 * Filet de sécurité : si le client ferme l'onglet après avoir payé, Helcim
 * prévient ce webhook (« Card Transaction ») et la commande est quand même
 * marquée payée. Reçoit TOUTES les transactions du compte (ex. terminal de la
 * clinique) : seules les ventes approuvées portant une facture NEO-<id> sont
 * traitées. Attend un court délai pour laisser /api/hcm/confirm passer d'abord
 * (la finalisation est de toute façon idempotente).
 * Pas de contrôle d'âge du message : un rejeu ne peut rien écrire deux fois.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const verifier = process.env.HELCIM_WEBHOOK_VERIFIER_TOKEN;
  if (!verifier) return NextResponse.json({ error: 'Webhook non configuré.' }, { status: 500 });
  const raw = await req.text();
  const ok = verifyWebhookSignature(
    { id: req.headers.get('webhook-id'), timestamp: req.headers.get('webhook-timestamp'), signature: req.headers.get('webhook-signature') },
    raw,
    verifier,
  );
  if (!ok) return NextResponse.json({ error: 'Signature invalide.' }, { status: 401 });

  let event: { id?: string | number; type?: string };
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ received: true, ignored: true }); }
  if (event.type !== 'cardTransaction' || !event.id) return NextResponse.json({ received: true, ignored: true });

  let orderId: string | null = null;
  try {
    const tx = await getHelcim().getCardTransaction(String(event.id));
    orderId = orderIdFromInvoice(tx.invoiceNumber);
    if (!orderId || !isApproved(tx)) return NextResponse.json({ received: true, ignored: true });

    const duHub = numeroDuHub(orderId);
    if (duHub) return await webhookHub(duHub, tx);

    await new Promise((r) => setTimeout(r, Number(process.env.HELCIM_WEBHOOK_GRACE_MS ?? 6000)));
    const order = await readOrder(orderId);
    if (!order) return NextResponse.json({ received: true, ignored: true });
    if (isPaidOrder(order)) {
      await reprendreCommandePayee(orderId, order);
      return NextResponse.json({ received: true });
    }

    const reason = transactionMismatch(order, orderId, tx);
    if (reason) {
      console.error(`[HELCIM] Webhook : transaction ${tx.transactionId} refusée pour #${orderId} : ${reason}.`);
      await addOrderNote(orderId, `ALERTE : paiement Helcim ${tx.transactionId} approuvé mais NON appliqué (${reason}). Vérifier dans Helcim et rembourser ou corriger.`);
      return NextResponse.json({ received: true, ignored: true });
    }
    if (order.status === 'cancelled') {
      await addOrderNote(orderId, 'ALERTE : paiement Helcim approuvé reçu sur une commande annulée, vérifier le stock.');
    }
    await finalizePaidOrder({
      orderId,
      order,
      transactionId: String(tx.transactionId),
      providerLabel: 'Helcim',
      amountCents: txCents(tx),
      detail: tx.approvalCode ? `, autorisation ${tx.approvalCode}` : '',
    });
    return NextResponse.json({ received: true });
  } catch (e) {
    // 4xx Helcim (droits, transaction introuvable) : relancer ne changera rien.
    if (e instanceof HelcimError && e.status >= 400 && e.status < 500) {
      console.error(`[HELCIM] Webhook : transaction ${event.id} illisible (${e.status}), ignorée.`);
      return NextResponse.json({ received: true, ignored: true });
    }
    console.error(`[HELCIM] Webhook échoué — transaction ${event.id}${orderId ? ` — commande #${orderId}` : ''} —`, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Traitement échoué.' }, { status: 500 }); // Helcim réessaiera
  }
}
