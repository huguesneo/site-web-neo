/**
 * Lecture du catalogue dans NEO Hub (fonction boutique-site) et traduction vers le
 * format des pages. Serveur seulement : la clé part dans un en-tête, jamais au navigateur.
 */
import type { GHLProduct } from '../../data/ghlProducts';
import { marqueProduit } from '../marques';
import { resolveCategory, sanitizeDescriptionHtml, stripHtml } from './texte';

interface HubProduit {
  numero: number;
  slug: string;
  nom: string;
  description_html: string;
  cache_grille: boolean;
  nom_option: string | null;
  seo_titre: string | null;
  seo_description: string | null;
  categories: number[];
  photos: Array<{ id: string; url: string }>;
  variantes: Array<{ numero: number | null; nom: string | null; prix_cents: number | null; en_stock: boolean; photo_id: string | null }>;
}
export interface HubReponse {
  ok: boolean;
  produits: HubProduit[];
  categories: Array<{ numero: number; slug: string; nom: string }>;
  adresses: Array<{ de: string; vers: string | null }>;
}

// Court : le Hub demande un rafraîchissement à chaque changement ; s'il n'y arrive pas,
// la boutique est à jour dans la minute quand même.
const TTL = 60;
const DELAI_MS = 8_000;

async function demander(): Promise<HubReponse> {
  const [url, cle] = [process.env.BOUTIQUE_HUB_URL, process.env.BOUTIQUE_CLE_SITE];
  if (!url || !cle) throw new Error('Variables BOUTIQUE_HUB_URL et BOUTIQUE_CLE_SITE manquantes');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-boutique-cle': cle },
    body: JSON.stringify({ op: 'catalogue' }),
    signal: AbortSignal.timeout(DELAI_MS),
    next: { revalidate: TTL, tags: ['boutique'] },
  });
  if (!res.ok) throw new Error(`NEO Hub boutique: ${res.status}`);
  const reponse: HubReponse = await res.json();
  if (!reponse.ok || !Array.isArray(reponse.produits)) throw new Error('NEO Hub boutique: réponse inattendue');
  return reponse;
}

const dollars = (cents: number | null) => ((cents ?? 0) / 100).toFixed(2);

export function depuisHub({ produits, categories }: Pick<HubReponse, 'produits' | 'categories'>): GHLProduct[] {
  const parNumero = new Map(categories.map((c) => [c.numero, c]));
  return produits
    .filter((p) => p.variantes.length > 0)
    .sort((a, b) => b.numero - a.numero) // les plus récents d'abord, comme WooCommerce
    .map((p) => {
      const siennes = p.categories.flatMap((n) => parNumero.get(n) ?? []);
      const photos = p.photos.map((f) => f.url);
      const formats = p.variantes.filter((v) => v.numero !== null);
      const seo = { ...(p.seo_titre && { titre: p.seo_titre }), ...(p.seo_description && { description: p.seo_description }) };
      return {
        id: String(p.numero),
        slug: p.slug,
        name: p.nom,
        category: resolveCategory({ categories: siennes.map((c) => ({ name: c.nom })) }),
        price: dollars(Math.min(...p.variantes.map((v) => v.prix_cents ?? 0))),
        image: photos[0] ?? '',
        images: photos.length ? photos : [''],
        checkoutUrl: `https://www.neoperformance.ca/boutique/${p.slug}`,
        description: stripHtml(p.description_html),
        descriptionHtml: sanitizeDescriptionHtml(p.description_html),
        marque: marqueProduit(p.nom).marque,
        wcCategories: siennes.map((c) => c.slug),
        inStock: p.variantes.some((v) => v.en_stock),
        ...(p.cache_grille && { horsListe: true as const }),
        ...(Object.keys(seo).length && { seo }),
        variationLabel: formats.length ? p.nom_option ?? undefined : undefined,
        variations: formats.length
          ? formats.map((v) => ({
              id: v.numero as number,
              label: v.nom ?? '',
              price: dollars(v.prix_cents),
              image: p.photos.find((f) => f.id === v.photo_id)?.url,
              inStock: v.en_stock,
            }))
          : undefined,
      };
    });
}

/** La liste de la boutique. Lève une erreur si le Hub ne répond pas ou ne rend aucun produit : jamais une boutique vide. */
export async function lireHub(): Promise<GHLProduct[]> {
  const produits = depuisHub(await demander()).filter((p) => !p.horsListe);
  if (!produits.length) throw new Error('NEO Hub ne rend aucun produit');
  return produits;
}

/** Un produit caché de la liste : sa page reste ouverte pour qui a le lien. */
export const lireHorsListe = async (slug: string) =>
  depuisHub(await demander()).find((p) => p.horsListe && p.slug === slug) ?? null;

export const lireAdresses = async () => (await demander()).adresses ?? [];
