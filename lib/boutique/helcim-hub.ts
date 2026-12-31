/** Les quatre temps d'un paiement Helcim pour une commande de NEO Hub : ouvrir, confirmer, abandonner, webhook. */
import { NextResponse } from 'next/server';
import { ecartTransaction } from '../helcim/order';
import { txCents, type HelcimTransaction } from '../helcim/server';
import { ouvrirSession, transactionVerifiee } from '../helcim/session';
import { annulerCommande, confirmerPaiement, dejaPayee, facturationDe, garderSession, lirePaiement, ouvrirPaiement, statutDe } from './commandes';

const PAS_LANCE = 'Le paiement n’a pas pu être lancé. Aucun montant n’a été prélevé : réessaie dans un instant.';
export const MISMATCH = 'Ce paiement ne correspond pas à la commande. Écris-nous à info@neoperformance.ca avant de réessayer.';
export const PAS_CONFIRME = 'Le paiement n’a pas pu être confirmé à cause d’une erreur technique. Pour éviter un double paiement, écris-nous à info@neoperformance.ca avant de réessayer.';

export async function initialiserHub(commande: number) {
  const o = await ouvrirPaiement(commande);
  if (o.type === 'panne') {
    await annulerCommande(commande); // la réponse s'est peut-être perdue après la réservation
    return NextResponse.json({ error: PAS_LANCE }, { status: 502 });
  }
  if (o.type === 'refus') return NextResponse.json({ error: o.erreur, code: o.motif }, { status: statutDe(o) });
  let jeton: string | undefined;
  try {
    const s = await ouvrirSession(commande, o.montant_cents, facturationDe(o.client));
    jeton = s.checkoutToken;
    // Sans le secret dans le Hub, on ne pourrait pas confirmer : la fenêtre ne s'ouvre pas.
    const garde = await garderSession(commande, s.checkoutToken, s.secretToken);
    if (garde.type === 'refus') return NextResponse.json({ error: garde.erreur }, { status: statutDe(garde) });
    if (garde.type === 'panne') throw new Error('session non gardée dans NEO Hub');
    return NextResponse.json({ checkoutToken: s.checkoutToken, amountCents: o.montant_cents });
  } catch (e) {
    console.error(`[HELCIM] Ouverture du paiement échouée — commande #${commande} —`, e instanceof Error ? e.message : e);
    await annulerCommande(commande, jeton); // libère la carte-cadeau et le code pour le prochain essai
    return NextResponse.json({ error: PAS_LANCE }, { status: 502 });
  }
}

const payer = (commande: number, tx: HelcimTransaction) =>
  confirmerPaiement(commande, { montant_cents: txCents(tx), transaction: String(tx.transactionId), paiement: 'Helcim' });
const non = (error: string, status: number) => NextResponse.json({ approved: false, error }, { status });

export async function confirmerHub(commande: number, data: Record<string, unknown>, hash: string) {
  try {
    const p = await lirePaiement(commande);
    if (p.type === 'panne') return non(PAS_CONFIRME, 502);
    if (p.type === 'refus') return non(p.erreur, statutDe(p));
    if (dejaPayee(p.etat)) return NextResponse.json({ approved: true });
    const tx = await transactionVerifiee(commande, data, hash, p.secret);
    if (!tx) return non(MISMATCH, 400);
    // Le montant est vérifié par le Hub, qui avertit Hugues s'il est faux.
    const ecart = ecartTransaction(tx, commande);
    if (ecart) {
      console.error(`[HELCIM] Transaction ${tx.transactionId} refusée pour #${commande} : ${ecart}.`);
      return non(MISMATCH, 400);
    }
    const r = await payer(commande, tx);
    if (r.type === 'panne') return non(PAS_CONFIRME, 502);
    if (r.type === 'refus') return non(r.erreur, statutDe(r));
    return NextResponse.json({ approved: true });
  } catch (e) {
    console.error(`[HELCIM] Confirmation échouée — commande #${commande} —`, e instanceof Error ? e.message : e);
    return non(PAS_CONFIRME, 502);
  }
}

export async function abandonnerHub(commande: number, jeton?: string) {
  // Seul le navigateur qui a ouvert la fenêtre connaît son jeton.
  if (!jeton) return NextResponse.json({ cancelled: false });
  const r = await annulerCommande(commande, jeton);
  if (r.type !== 'ok') return NextResponse.json({ cancelled: false });
  return NextResponse.json({ cancelled: r.annulee === true, ...(r.payee ? { paid: true } : {}) });
}

/** Transaction approuvée, annoncée par Helcim. Une panne rend 500 : Helcim réessaiera. */
export async function webhookHub(commande: number, tx: HelcimTransaction) {
  const ecart = ecartTransaction(tx, commande);
  const r = ecart ? null : await payer(commande, tx);
  if (r?.type === 'panne') return NextResponse.json({ error: 'Traitement échoué.' }, { status: 500 });
  if (r?.type === 'ok') return NextResponse.json({ received: true });
  console.error(`[HELCIM] Webhook : transaction ${tx.transactionId} refusée pour #${commande} : ${ecart ?? r?.motif}.`);
  return NextResponse.json({ received: true, ignored: true });
}
