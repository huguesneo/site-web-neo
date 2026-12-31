import { NextRequest, NextResponse } from 'next/server';
import { addOrderNote } from '../../../../lib/order-notes';
import { reprendreCommandePayee } from '../../../../lib/boutique/paiement';
import { finalizePaidOrder, readOrder } from '../../../../lib/payments/finalize';
import { txCents } from '../../../../lib/helcim/server';
import { transactionVerifiee } from '../../../../lib/helcim/session';
import { numeroDuHub } from '../../../../lib/boutique/commandes';
import { confirmerHub, MISMATCH, PAS_CONFIRME } from '../../../../lib/boutique/helcim-hub';
import { HELCIM_META, isPaidOrder, readMeta, transactionMismatch } from '../../../../lib/helcim/order';

/**
 * Appelée par le navigateur après l'événement SUCCESS de la fenêtre Helcim.
 * Ne croit jamais le navigateur : vérifie le hash avec le secret gardé sur la
 * commande, relit la transaction chez Helcim, puis finalise la commande.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: { orderId?: string | number; rawDataResponse?: { data?: Record<string, unknown>; hash?: string } };
  try { body = await req.json(); } catch { return NextResponse.json({ approved: false, error: 'Requête invalide.' }, { status: 400 }); }
  const { orderId, rawDataResponse } = body;
  const data = rawDataResponse?.data;
  if (!orderId || !data || typeof rawDataResponse?.hash !== 'string') {
    return NextResponse.json({ approved: false, error: 'Requête invalide.' }, { status: 400 });
  }

  const duHub = numeroDuHub(orderId);
  if (duHub) return confirmerHub(duHub, data, rawDataResponse.hash);

  try {
    const order = await readOrder(orderId);
    if (!order) return NextResponse.json({ approved: false, error: 'Commande introuvable.' }, { status: 404 });
    if (isPaidOrder(order)) {
      await reprendreCommandePayee(orderId, order);
      return NextResponse.json({ approved: true });
    }

    const secret = readMeta(order, HELCIM_META.secret);
    const tx = await transactionVerifiee(orderId, data, rawDataResponse.hash, secret);
    if (!tx) return NextResponse.json({ approved: false, error: MISMATCH }, { status: 400 });

    const reason = transactionMismatch(order, orderId, tx);
    if (reason) {
      console.error(`[HELCIM] Transaction ${tx.transactionId} refusée pour #${orderId} : ${reason}.`);
      await addOrderNote(orderId, `Paiement Helcim ${tx.transactionId ?? '?'} NON appliqué : ${reason}. Vérifier dans Helcim avant toute action.`);
      return NextResponse.json({ approved: false, error: MISMATCH }, { status: 400 });
    }

    await finalizePaidOrder({
      orderId,
      order,
      transactionId: String(tx.transactionId),
      providerLabel: 'Helcim',
      amountCents: txCents(tx),
      detail: tx.approvalCode ? `, autorisation ${tx.approvalCode}` : '',
    });
    return NextResponse.json({ approved: true });
  } catch (e) {
    console.error(`[HELCIM] Confirmation échouée — commande #${orderId} —`, e instanceof Error ? e.message : e);
    return NextResponse.json({ approved: false, error: PAS_CONFIRME }, { status: 502 });
  }
}
