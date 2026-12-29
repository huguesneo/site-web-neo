/**
 * « Suivre ton colis » : l'état d'une commande, lu dans NEO Hub (fonction boutique-site)
 * avec la clé au hasard du courriel. Serveur seulement. Le Hub ne rend ni nom, ni adresse,
 * ni produits.
 */
export interface Suivi {
  /** preparation : pas encore partie. partie : partie, sans numéro connu. suivi : numéro connu. */
  etat: 'preparation' | 'partie' | 'suivi';
  transporteur: string | null;
  numero: string | null;
  expedie_le: string | null;
}
export type Lecture = { type: 'ok'; suivi: Suivi } | { type: 'inconnu' } | { type: 'panne' };

export async function lireSuivi(cle: string): Promise<Lecture> {
  if (!/^[0-9a-f]{32}$/.test(cle)) return { type: 'inconnu' };
  try {
    const [url, cleSite] = [process.env.BOUTIQUE_HUB_URL, process.env.BOUTIQUE_CLE_SITE];
    if (!url || !cleSite) throw new Error('Variables BOUTIQUE_HUB_URL et BOUTIQUE_CLE_SITE manquantes');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-boutique-cle': cleSite },
      body: JSON.stringify({ op: 'suivi', cle }),
      signal: AbortSignal.timeout(8_000),
      cache: 'no-store',
    });
    const reponse = (await res.json()) as { ok: boolean; suivi?: Suivi | null };
    if (!res.ok || !reponse.ok) throw new Error(`NEO Hub suivi: ${res.status}`);
    return reponse.suivi ? { type: 'ok', suivi: reponse.suivi } : { type: 'inconnu' };
  } catch (e) {
    console.error('[suivi]', e instanceof Error ? e.message : e);
    return { type: 'panne' };
  }
}

/** Page de suivi du transporteur, ou null si on ne la connaît pas : le numéro reste affiché. */
export function lienTransporteur(transporteur: string | null, numero: string): string | null {
  const n = encodeURIComponent(numero);
  switch (transporteur?.trim().toUpperCase()) {
    case 'GLS':
      return `https://gls-group.com/CA/fr/expedier-et-recevoir/suivre-un-envoi/?match=${n}`;
    case 'UPS':
      return `https://www.ups.com/track?loc=fr_CA&tracknum=${n}`;
    case 'ICS': // pas d'adresse directe : la cliente colle son numéro
      return 'https://www.icscourier.ca/online-services/parcel-tracking.aspx';
    default:
      return null;
  }
}
