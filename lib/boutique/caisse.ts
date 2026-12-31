/**
 * La caisse : cartes-cadeaux et codes promo tenus par NEO Hub (fonction boutique-caisse).
 * Serveur seulement. BOUTIQUE_CARTES=hub l'allume ; sinon la boutique se sert de WordPress.
 *
 * Trois issues, jamais confondues : réussite, refus (le Hub a tranché, `erreur` se montre à
 * la cliente) et panne (on ne sait rien de ce qui s'est passé). Toutes les opérations
 * peuvent être refaites sans danger. Rien de ce qui est envoyé ou reçu n'est journalisé.
 */
import type { WCCoupon } from '../coupon-rules';

const DELAI_MS = 8_000;

export const caisseActive = () => process.env.BOUTIQUE_CARTES === 'hub';

/** `statut` : le statut HTTP voulu par le Hub. `devis` : le nouveau prix, quand le total a changé. */
export type Refus = { type: 'refus'; motif: string; erreur: string; statut?: number; devis?: object };
export type Panne = { type: 'panne' };
export type Issue<T> = ({ type: 'ok' } & T) | Refus | Panne;

/** Un appel à NEO Hub. BOUTIQUE_HUB_URL pointe sur boutique-site ; les autres fonctions sont ses voisines. */
export async function appeler<T>(op: string, corps: object, complete: (r: T) => boolean = () => true, vers: { fonction: string; delai: number; refus400?: boolean } = { fonction: 'boutique-caisse', delai: DELAI_MS }): Promise<Issue<T>> {
  try {
    const [url, cle] = [process.env.BOUTIQUE_HUB_URL, process.env.BOUTIQUE_CLE_SITE];
    if (!url || !cle) throw new Error('Variables BOUTIQUE_HUB_URL et BOUTIQUE_CLE_SITE manquantes');
    const res = await fetch(String(new URL(vers.fonction, url)), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-boutique-cle': cle },
      body: JSON.stringify({ op, ...corps }),
      signal: AbortSignal.timeout(vers.delai),
      cache: 'no-store',
    });
    // refus400 : cette fonction met la phrase d'un refus dans un 400. Tout autre statut est une panne.
    if (!res.ok && !(vers.refus400 && res.status === 400)) throw new Error(`HTTP ${res.status}`);
    const r = await res.json();
    if (r?.ok === false && typeof r.motif === 'string') {
      if (r.motif === 'pas_en_service') throw new Error('la caisse n’est pas en service');
      const { statut, devis } = r;
      return { type: 'refus', motif: r.motif, erreur: r.erreur || 'Un problème est survenu. Réessaie dans un instant.', ...(statut ? { statut } : {}), ...(devis ? { devis } : {}) };
    }
    if (!res.ok || r?.ok !== true || !complete(r)) throw new Error('réponse inattendue');
    return { ...r, type: 'ok' };
  } catch (e) {
    console.error(`[${vers.fonction}] ${op} : ${e instanceof SyntaxError ? 'réponse illisible' : e instanceof Error ? e.message : 'panne'}`);
    return { type: 'panne' };
  }
}

export interface CarteLue { numero: string; disponible_cents: number; active: boolean; expiree: boolean }
export const carteLire = (numero: string) =>
  appeler<{ carte: CarteLue }>('carte_lire', { numero }, (r) => Number.isInteger(r.carte?.disponible_cents));

/** Pourquoi une carte ne peut pas servir, ou null. Mêmes phrases qu'avec WordPress. */
export function carteRefusee(c: CarteLue): { statut: 404 | 409; erreur: string } | null {
  if (!c.active) return { statut: 404, erreur: CARTE_INTROUVABLE };
  if (c.expiree) return { statut: 409, erreur: 'Cette carte-cadeau est expirée.' };
  if (c.disponible_cents <= 0) return { statut: 409, erreur: 'Le solde de cette carte-cadeau est épuisé.' };
  return null;
}
export const CARTE_INTROUVABLE = 'Cette carte-cadeau est introuvable ou désactivée.';

export const codeLire = (code: string, courriel?: string) =>
  appeler<{ code: WCCoupon; autre_courriel: boolean; deja_utilise: boolean }>(
    'code_lire', { code, ...(courriel ? { courriel } : {}) }, (r) => typeof r.code?.discount_type === 'string');

export const reserver = (d: { commande: number; courriel: string; total_cents: number; code?: string; carte?: string }) =>
  appeler<{ carte: { id: string; numero: string; montant_cents: number } | null }>('reserver', d, (r) =>
    !d.carte || (Number.isInteger(r.carte?.montant_cents) && r.carte.montant_cents > 0 && r.carte.montant_cents <= d.total_cents));

interface Reglement { commande: number; carte?: string; carte_cents?: number }
export const tenir = (d: Reglement) => appeler<object>('tenir', d);
export const confirmer = (d: Reglement & { courriel?: string; strict?: boolean }) => appeler<{ deja: boolean }>('confirmer', d);
export const relacher = (commande: number) => appeler<object>('relacher', { commande });

export interface CarteVoulue { ligne: number; rang: number; montant_cents: number }
export const cartesAchat = (d: { commande: number; courriel: string; nom?: string; cartes: CarteVoulue[] }) =>
  appeler<{ cartes: Array<{ ligne: number; rang: number; numero: string }> }>('cartes_achat', d, (r) =>
    Array.isArray(r.cartes) && d.cartes.every((v) => r.cartes.some((c) => c.ligne === v.ligne && c.rang === v.rang && !!c.numero)));

export interface CarteDeCliente {
  numero: string; solde_cents: number; active: boolean; expiree: boolean; expire_le: string | null;
  origine: 'reçue' | 'achetée'; courriel: string | null; cree_le: string | null;
}
export const cartesClient = (courriel: string) =>
  appeler<{ cartes: CarteDeCliente[] }>('cartes_client', { courriel }, (r) => Array.isArray(r.cartes));
