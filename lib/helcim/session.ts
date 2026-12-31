/** Ouvrir une session HelcimPay.js et vérifier sa réponse, que la commande soit dans WooCommerce ou dans NEO Hub. */
import { getHelcim, HelcimError, invoiceFor, validateHash, type HelcimTransaction } from './server';
import { customerRequestFor } from './order';

const NEO_BRAND_COLOR = '00BBB1'; // --color-neo (index.css)

export async function ouvrirSession(orderId: string | number, cents: number, billing: Record<string, unknown>): Promise<{ checkoutToken: string; secretToken: string }> {
  const dollars = Math.round(cents) / 100;
  const contactName = `${billing.first_name ?? ''} ${billing.last_name ?? ''}`.trim() || `Client commande #${orderId}`;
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
  const customerRequest = customerRequestFor({ billing }, orderId);
  if (!customerRequest) return getHelcim().initialize(base);
  try {
    return await getHelcim().initialize({ ...base, customerRequest });
  } catch (e) {
    if (!(e instanceof HelcimError && e.status >= 400 && e.status < 500)) throw e;
    console.warn(`[HELCIM] Adresse refusée par Helcim, ouverture sans adresse — commande #${orderId} —`, e.message);
    return getHelcim().initialize(base);
  }
}

/**
 * La transaction annoncée par le navigateur, si elle est vraie. null = à refuser.
 *
 * Hash valide : la réponse est signée avec le secret que seuls Helcim et notre
 * serveur connaissent (validation documentée par Helcim) ; on l'utilise telle
 * quelle, sans dépendre du droit de lecture des transactions du jeton.
 * Hash non concordant (format JSON de Helcim) : on relit la transaction chez
 * Helcim et on n'accepte que si Helcim la rattache à cette commande (NEO-<id>).
 */
export async function transactionVerifiee(orderId: string | number, data: Record<string, unknown>, hash: string, secret: string | null | undefined): Promise<HelcimTransaction | null> {
  if (secret && validateHash(data, hash, secret)) return data as unknown as HelcimTransaction;
  let tx: HelcimTransaction;
  try {
    tx = await getHelcim().getCardTransaction(String(data.transactionId ?? ''));
  } catch (e) {
    if (!(e instanceof HelcimError && e.status >= 400 && e.status < 500)) throw e;
    console.error(`[HELCIM] Hash invalide et transaction illisible (${e.status}) — commande #${orderId}.`);
    return null;
  }
  if (tx.invoiceNumber !== invoiceFor(orderId)) {
    console.error(`[HELCIM] Hash invalide et transaction non rattachée — commande #${orderId}.`);
    return null;
  }
  console.warn(`[HELCIM] Hash non concordant, accepté via la facture ${tx.invoiceNumber} — commande #${orderId}.`);
  return tx;
}
