/**
 * Les commandes créées et payées dans NEO Hub (fonction boutique-commandes). Serveur seulement.
 *
 * BOUTIQUE_COMMANDES : « woo » (défaut), « essai » (seulement les courriels de
 * BOUTIQUE_COMMANDES_ESSAI, séparés par des virgules) ou « hub ». Il ne décide que de la
 * CRÉATION : une commande du Hub (numéro 10000 et plus) se finit toujours dans le Hub.
 *
 * Le Hub calcule tout : il reçoit des numéros de produits et des quantités, jamais un prix.
 * Une panne se dit à la cliente ; on ne se rabat jamais sur WordPress.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { appeler, type Issue, type Refus } from './caisse';
import { resolveProvider } from '../payments/provider';

const DELAI_MS = 10_000;

export const modeCommandes = (): 'woo' | 'essai' | 'hub' => {
  const v = (process.env.BOUTIQUE_COMMANDES ?? '').trim();
  // Le Hub ne sait vérifier que les paiements Helcim.
  return (v === 'hub' || v === 'essai') && resolveProvider(process.env.PAYMENT_PROVIDER) === 'helcim' ? v : 'woo';
};

/** Cette personne commande-t-elle dans le Hub ? */
export function versLeHub(courriel: unknown): boolean {
  const mode = modeCommandes();
  if (mode !== 'essai') return mode === 'hub';
  const c = String(courriel ?? '').trim().toLowerCase();
  return !!c && (process.env.BOUTIQUE_COMMANDES_ESSAI ?? '').toLowerCase().split(',').some((x) => x.trim() === c);
}

/** Le numéro d'une commande du Hub, ou null. */
export function numeroDuHub(orderId: unknown): number | null {
  const n = /^\d{1,9}$/.test(String(orderId ?? '')) ? Number(orderId) : 0;
  return n >= 10000 ? n : null;
}

/**
 * Rendue à la création et exigée pour payer : les numéros se suivent, donc sans elle n'importe qui
 * pourrait ouvrir (puis annuler) la commande d'une autre et voir son adresse chez Helcim.
 */
export const preuveCommande = (commande: number) =>
  createHmac('sha256', process.env.BOUTIQUE_CLE_SITE || '').update(`commande:${commande}`).digest('hex').slice(0, 32);
export function preuveValide(commande: number, preuve: unknown): boolean {
  const [a, b] = [Buffer.from(preuveCommande(commande)), Buffer.from(String(preuve ?? ''))];
  return !!process.env.BOUTIQUE_CLE_SITE && a.length === b.length && timingSafeEqual(a, b);
}

const demander = <T>(op: string, corps: object, complete?: (r: T) => boolean): Promise<Issue<T>> =>
  appeler<T>(op, corps, complete, { fonction: 'boutique-commandes', delai: DELAI_MS, refus400: true });
const cents = (...v: unknown[]) => v.every((x) => Number.isInteger(x) && (x as number) >= 0);

export interface Devis {
  sous_total_cents: number;
  rabais: { code: number; client: number; carte: number };
  livraison_cents: number;
  /** Nom de la taxe → montant. */
  taxes: Record<string, number>;
  total_cents: number;
  code: string | null;
  carte_cents: number;
  a_payer_cents: number;
}

export interface DemandeSite {
  items?: Array<{ product_id: number | string; variation_id?: number | string; quantity: number }>;
  billing?: Record<string, string>;
  customer_note?: string;
  couponCode?: string | null;
  giftCardNumber?: string | null;
  pickup?: boolean;
  /** Le total que la page montrait, avant la carte-cadeau. Le Hub refuse si le vrai est différent. */
  totalVuCents?: number;
}

function panierDe(d: DemandeSite) {
  const panier = (Array.isArray(d.items) ? d.items : []).map((i) => {
    const variante = Number(i.variation_id);
    return {
      produit: Number(i.product_id),
      ...(Number.isInteger(variante) && variante > 0 ? { variante } : {}),
      quantite: Math.max(1, Math.floor(Number(i.quantity)) || 1),
    };
  }).filter((l) => Number.isInteger(l.produit) && l.produit > 0);
  const [code, carte, courriel] = [d.couponCode, d.giftCardNumber, d.billing?.email].map((v) => String(v ?? '').trim());
  return { panier, courriel, code, carte, mode: d.pickup === true ? 'cueillette' : 'livraison', province: String(d.billing?.state ?? '') };
}
const facultatifs = (v: { courriel: string; code: string; carte: string }) => ({
  ...(v.courriel ? { courriel: v.courriel } : {}), ...(v.code ? { code: v.code } : {}), ...(v.carte ? { carte: v.carte } : {}),
});

/** Le vrai prix du panier, sans rien créer. `client` : le site a vérifié le compte lui-même. */
export async function demanderDevis(d: DemandeSite, client: boolean): Promise<Issue<Devis> | null> {
  const { panier, mode, province, ...v } = panierDe(d);
  if (!panier.length) return null;
  // Un courriel encore en train d'être tapé ne doit pas empêcher de voir le prix.
  if (!/^\S+@\S+\.\S{2,}$/.test(v.courriel)) v.courriel = '';
  return demander<Devis>('devis', { panier, mode, province, client, ...facultatifs(v) }, (r) =>
    cents(r.sous_total_cents, r.livraison_cents, r.total_cents, r.carte_cents, r.a_payer_cents) && !!r.rabais && !!r.taxes);
}

/** La réponse de create-order, pour une commande du Hub. */
export async function creerDansLeHub(d: DemandeSite, client: boolean): Promise<{ statut: number; corps: object }> {
  const { panier, mode, province, ...v } = panierDe(d);
  if (!panier.length) return { statut: 400, corps: { error: 'Panier vide ou articles invalides.' } };
  const b = d.billing ?? {};
  const r = await demander<{ commande: number; carte_cents: number; a_payer_cents: number; rabais_cents: number }>('creer', {
    panier, mode, province, client, ...facultatifs(v),
    prenom: b.first_name, nom: b.last_name, telephone: b.phone,
    adresse: { rue: b.address_1, rue2: b.address_2, ville: b.city, province: b.state, code_postal: b.postcode, pays: b.country },
    note: d.customer_note,
    ...(Number.isSafeInteger(d.totalVuCents) ? { total_vu_cents: d.totalVuCents } : {}),
  }, (x) => numeroDuHub(x.commande) !== null && cents(x.carte_cents, x.a_payer_cents, x.rabais_cents));
  if (r.type === 'panne') {
    return { statut: 502, corps: { error: 'Ta commande n’a pas pu être créée à cause d’une erreur de notre côté. Rien n’a été payé. Réessaie dans un instant, ou écris-nous à info@neoperformance.ca.' } };
  }
  if (r.type === 'refus') return { statut: statutDe(r), corps: { error: r.erreur, ...(r.devis ? { devis: r.devis } : {}) } };
  return { statut: 200, corps: { orderId: r.commande, total: r.a_payer_cents / 100, discountTotal: r.rabais_cents / 100, giftCardApplied: r.carte_cents / 100, isClient: client, preuve: preuveCommande(r.commande) } };
}

/** Le statut HTTP choisi par le Hub pour un refus. */
export const statutDe = ({ statut: s }: Refus) => (s && s >= 400 && s < 600 ? s : 409);

interface ClientHub { prenom: string; nom: string; courriel: string; telephone: string | null; adresse: Record<string, string | null> | null }
/** Tient la carte et le code, et rend le montant à encaisser. */
export const ouvrirPaiement = (commande: number) =>
  demander<{ montant_cents: number; client: ClientHub }>('ouvrir', { commande }, (r) => cents(r.montant_cents) && r.montant_cents > 0 && !!r.client);
export const garderSession = (commande: number, jeton: string, secret: string) => demander<object>('session', { commande, jeton, secret });
export const lirePaiement = (commande: number) =>
  demander<{ etat: string; attendu_cents: number; secret: string | null }>('paiement', { commande }, (r) => typeof r.etat === 'string');
/** Marque la commande payée. Redemandé une fois si la réponse se perd : le Hub ne confirme qu'une fois. */
export async function confirmerPaiement(commande: number, p: { montant_cents: number; transaction?: string; paiement: string }) {
  const essai = () => demander<{ deja: boolean }>('confirmer', { commande, ...p });
  const r = await essai();
  return r.type === 'panne' ? essai() : r;
}
export const annulerCommande = (commande: number, jeton?: string) =>
  demander<{ annulee: boolean; payee: boolean }>('annuler', { commande, ...(jeton ? { jeton } : {}) });

export const dejaPayee = (etat: string) => ['payee', 'terminee', 'remboursee'].includes(etat);

/** L'adresse, sous les noms de WooCommerce que la fenêtre Helcim sait lire. */
export const facturationDe = ({ prenom, nom, courriel, telephone, adresse: a }: ClientHub) => ({
  first_name: prenom, last_name: nom, email: courriel, phone: telephone,
  address_1: a?.rue, address_2: a?.rue2, city: a?.ville, state: a?.province, postcode: a?.code_postal, country: a?.pays,
});

interface CommandeHub {
  numero: number; etat: string; creee_le: string; total_cents: number; livraison_cents: number; rabais_cents: number;
  suivi: { transporteur: string | null; numero: string } | null;
  lignes: Array<{ rang: number; nom: string; quantite: number; net_cents: number }> | null;
}
const ETATS: Record<string, string> = { payee: 'processing', terminee: 'completed', annulee: 'cancelled', remboursee: 'refunded' };

/** « Mes commandes » : celles du Hub, dans la forme de la page. Le courriel vient du compte connecté. null = panne. */
export async function commandesDuCompte(courriel: string) {
  const r = await demander<{ commandes: CommandeHub[] }>('commandes_client', { courriel }, (x) => Array.isArray(x.commandes));
  if (r.type !== 'ok') return null;
  return r.commandes.map((c) => ({
    id: c.numero, number: String(c.numero), status: ETATS[c.etat] ?? c.etat, dateCreated: c.creee_le,
    total: c.total_cents / 100, currency: 'CAD', discountTotal: c.rabais_cents / 100, shippingTotal: c.livraison_cents / 100,
    tracking: c.suivi ? { provider: c.suivi.transporteur ?? undefined, number: c.suivi.numero } : null,
    items: (c.lignes ?? []).map((l) => ({ id: l.rang, name: l.nom, quantity: l.quantite, total: l.net_cents / 100, image: null as string | null })),
  }));
}
