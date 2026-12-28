/**
 * Module SERVEUR — les produits de la boutique, par WooCommerce ou par NEO Hub.
 *
 * BOUTIQUE_CATALOGUE=hub : lus dans NEO Hub, avec WooCommerce en secours. Absente
 * ou « woo » : WooCommerce, comme avant.
 *
 * ⚠️ Server-only : les clés WooCommerce (consumer_key / consumer_secret) ne
 * doivent JAMAIS atteindre le navigateur. Ce fichier est importé uniquement
 * depuis des Server Components et des routes API. Le `import 'server-only'`
 * fait échouer le build si un composant client l'importe par erreur.
 *
 * Avantages vs l'ancien fetch côté client :
 *   • Sécurité : la clé secrète reste sur le serveur (plus exposée dans le JS).
 *   • SEO : le HTML de la boutique arrive pré-rempli → Google indexe les produits.
 *   • Vitesse : résultat mis en cache (revalidate) → on ne tape plus WooCommerce
 *     à chaque visite.
 */
import 'server-only';
import { GHLProduct, ProductVariation } from '../data/ghlProducts';
import { lireAdresses, lireHorsListe, lireHub } from '../lib/boutique/hub';
import { decodeEntities, normalize, resolveCategory, sanitizeDescriptionHtml, stripHtml } from '../lib/boutique/texte';
import { marqueProduit } from '../lib/marques';

// ─── Config / env (NON public) ────────────────────────────────────────────────

const WC_BASE = process.env.WC_URL;
const WC_KEY = process.env.WC_KEY;
const WC_SECRET = process.env.WC_SECRET;

// Durée de cache des produits (secondes). 10 min : la boutique change rarement,
// mais reste fraîche sans intervention.
const PRODUCTS_TTL = 600;

// ─── Types WooCommerce ──────────────────────────────────────────────────────────

interface WCProduct {
  id: number;
  name: string;
  type: string;
  price: string;
  regular_price: string;
  sale_price: string;
  permalink: string;
  description: string;
  short_description: string;
  categories: Array<{ id: number; name: string; slug: string }>;
  images: Array<{ src: string; alt: string }>;
  attributes: Array<{ id: number; name: string; variation: boolean; options: string[] }>;
  status: string;
  catalog_visibility: string;
  stock_status: string; // 'instock' | 'outofstock' | 'onbackorder'
}

interface WCVariation {
  id: number;
  price: string;
  attributes: Array<{ name: string; option: string }>;
  image?: { src: string; alt: string };
  stock_status: string;
  status?: string; // 'private' : format retiré
}

// ─── Fetch bas niveau ───────────────────────────────────────────────────────────

function wcUrl(path: string, params: Record<string, string> = {}): string {
  if (!WC_BASE || !WC_KEY || !WC_SECRET) {
    throw new Error('Variables WooCommerce manquantes (WC_URL, WC_KEY, WC_SECRET). Configurez-les dans Netlify → Environment variables.');
  }
  const url = new URL(`${WC_BASE}/wp-json/wc/v3${path}`);
  url.searchParams.set('consumer_key', WC_KEY);
  url.searchParams.set('consumer_secret', WC_SECRET);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

// Le cache repose sur le Data Cache de Next.js (`next.revalidate`) : la réponse
// WooCommerce est conservée PRODUCTS_TTL secondes, partagée entre toutes les
// requêtes. La page boutique et la route /api/products portent aussi
// `revalidate = 600`, donc le HTML rendu est lui-même mis en cache.
const PAR_PAGE = 100;
async function fetchWCProducts(): Promise<WCProduct[]> {
  const tous: WCProduct[] = [];
  for (let page = 1; ; page++) {
    const res = await fetch(wcUrl('/products', { per_page: String(PAR_PAGE), page: String(page), status: 'publish' }), {
      next: { revalidate: PRODUCTS_TTL, tags: ['boutique'] },
    });
    if (!res.ok) throw new Error(`WooCommerce produits: ${res.status}`);
    const lot: WCProduct[] = await res.json();
    tous.push(...lot);
    if (lot.length < PAR_PAGE) return tous;
  }
}

async function fetchWCVariations(productId: number): Promise<WCVariation[]> {
  const res = await fetch(wcUrl(`/products/${productId}/variations`, { per_page: '100' }), {
    next: { revalidate: PRODUCTS_TTL, tags: ['boutique'] },
  });
  if (!res.ok) throw new Error(`WooCommerce variations ${productId}: ${res.status}`);
  return ((await res.json()) as WCVariation[]).filter((v) => v.status !== 'private');
}

// ─── Helpers de mappage ─────────────────────────────────────────────────────────

// Les médias WooCommerce (images produits) sont servis par WordPress (WP Engine),
// accessible via wp.neoperformance.ca. Mais l'API renvoie des URLs codées en dur sur
// www.neoperformance.ca : depuis la migration DNS, ce host pointe vers ce site Next
// (Netlify) et ne sert donc plus les fichiers /wp-content/ → images cassées. On
// réécrit l'hôte des médias vers wp.neoperformance.ca, qui sert toujours WordPress.
const WP_MEDIA_HOST = 'wp.neoperformance.ca';
function rewriteMediaHost(src: string): string {
  return src.replace(
    /^(https?:\/\/)(?:www\.)?neoperformance\.ca\//i,
    `$1${WP_MEDIA_HOST}/`
  );
}

// Slug « propre » pour les URLs (repli si le permalink WooCommerce est inexploitable).
function slugify(s: string): string {
  return normalize(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Le slug canonique d'un produit = dernier segment du permalink WooCommerce
// (ex. https://.../produit/proteine-atp/ → "proteine-atp"). On conserve ainsi
// l'URL que WooCommerce a déjà générée ; repli sur le nom si besoin.
function slugFromPermalink(permalink: string, fallbackName: string): string {
  try {
    const segments = new URL(permalink).pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1];
    if (last) return decodeURIComponent(last);
  } catch {
    /* permalink absent/malformé → repli */
  }
  return slugify(fallbackName);
}

function variationAttrName(p: WCProduct): string | undefined {
  return (p.attributes ?? []).find((a) => a.variation)?.name;
}

function mapVariation(v: WCVariation): ProductVariation {
  return {
    id: v.id,
    label: (v.attributes ?? []).map((a) => decodeEntities(a.option)).filter(Boolean).join(' · '),
    price: parseFloat(v.price || '0').toFixed(2),
    image: v.image?.src ? rewriteMediaHost(v.image.src) : undefined,
    inStock: v.stock_status !== 'outofstock',
  };
}

function mapWCProduct(brut: WCProduct, variations?: WCVariation[]): GHLProduct {
  const p = { ...brut, name: decodeEntities(brut.name) }; // WordPress range « & » en « &amp; »
  const price = p.price || p.regular_price || '0.00';
  const images = (p.images ?? []).map((i) => rewriteMediaHost(i.src)).filter(Boolean);
  const category = resolveCategory(p);
  const rawDescription = p.description || p.short_description || '';
  const description = stripHtml(rawDescription);
  const descriptionHtml = sanitizeDescriptionHtml(rawDescription);

  const mappedVariations = (variations ?? [])
    .map(mapVariation)
    .filter((v) => v.label.length > 0);

  // Disponibilité : pour un produit variable, on est dispo tant qu'AU MOINS une
  // variante l'est (les variantes épuisées sont déjà barrées individuellement).
  // Pour un produit simple, on suit le statut WooCommerce — seul 'outofstock'
  // bloque (un 'onbackorder' / réappro reste achetable, comme pour les variantes).
  const inStock = mappedVariations.length
    ? mappedVariations.some((v) => v.inStock)
    : p.stock_status !== 'outofstock';

  return {
    id: String(p.id),
    slug: slugFromPermalink(p.permalink, p.name),
    name: p.name,
    category,
    price: parseFloat(price).toFixed(2),
    image: images[0] ?? '',
    images: images.length ? images : [''],
    checkoutUrl: p.permalink,
    description,
    descriptionHtml,
    marque: marqueProduit(p.name).marque,
    wcCategories: (p.categories ?? []).map((c) => c.slug),
    inStock,
    variationLabel: mappedVariations.length ? variationAttrName(p) : undefined,
    variations: mappedVariations.length ? mappedVariations : undefined,
  };
}

// ─── API publique (serveur) ──────────────────────────────────────────────────────

const parHub = () => process.env.BOUTIQUE_CATALOGUE === 'hub';

/**
 * Produits de la boutique, mappés et prêts à l'affichage, gardés en cache par Next.
 *
 * Par WooCommerce : [] en cas d'erreur, la page se rend quand même.
 * Par NEO Hub : si le Hub ne répond pas ou ne rend aucun produit, WooCommerce prend
 * le relais. Si les deux manquent, une erreur : Next garde alors la dernière bonne
 * page au lieu d'afficher une boutique vide. Pendant le build, il n'y a pas de
 * dernière page : [] pour ne pas bloquer une mise en ligne.
 */
export async function getShopProducts(): Promise<GHLProduct[]> {
  if (!parHub()) {
    try {
      return await loadShopProducts();
    } catch (err) {
      console.error('Erreur chargement boutique WooCommerce (serveur):', err);
      return [];
    }
  }
  try {
    return await lireHub();
  } catch (err) {
    console.error('NEO Hub indisponible pour la boutique, WooCommerce prend le relais:', err);
  }
  try {
    const produits = await loadShopProducts();
    if (!produits.length) throw new Error('WooCommerce ne rend aucun produit');
    return produits;
  } catch (err) {
    console.error('Erreur chargement boutique (NEO Hub et WooCommerce):', err);
    if (process.env.NEXT_PHASE === 'phase-production-build') return [];
    throw err;
  }
}

/** Où mène l'ancienne adresse d'un produit renommé (pour de bon) ou retiré (il peut revenir). null : adresse inconnue. */
export async function adresseRemplacee(slug: string): Promise<{ vers: string; pourDeBon: boolean } | null> {
  if (!parHub()) return null;
  try {
    const trouvee = (await lireAdresses()).find((a) => a.de === slug);
    if (!trouvee) return null;
    return trouvee.vers ? { vers: `/boutique/${trouvee.vers}`, pourDeBon: true } : { vers: '/boutique', pourDeBon: false };
  } catch {
    return null;
  }
}

/**
 * Un produit par son slug d'URL, pour la page dédiée /boutique/[slug].
 * S'appuie sur le même cache que la grille (getShopProducts). Renvoie null si
 * introuvable → la page rend un 404.
 */
export async function getProductBySlug(slug: string): Promise<GHLProduct | null> {
  const products = await getShopProducts();
  const trouve = products.find((p) => p.slug === slug);
  if (trouve || !parHub()) return trouve ?? null;
  return lireHorsListe(slug).catch(() => null);
}

async function loadShopProducts(): Promise<GHLProduct[]> {
  const raw = await fetchWCProducts();
  const visible = raw.filter((p) => p.catalog_visibility !== 'hidden');

  const isVariable = (p: WCProduct) =>
    (p.attributes ?? []).some((a) => a.variation) || p.type !== 'simple';

  const variationsById = new Map<number, WCVariation[]>();
  await Promise.all(
    visible.filter(isVariable).map(async (p) => {
      try {
        variationsById.set(p.id, await fetchWCVariations(p.id));
      } catch (e) {
        console.warn(`Variations indisponibles pour #${p.id} (${p.name})`, e);
      }
    })
  );

  return visible.map((p) => mapWCProduct(p, variationsById.get(p.id)));
}
