export {};
/*
 * Catalogue de la boutique : WooCommerce par défaut, NEO Hub derrière BOUTIQUE_CATALOGUE=hub.
 * Lancer : npx tsx scripts/test-boutique-catalogue.ts
 */
import Module from 'node:module';
import { compteur } from './outils/faux-navigateur';

Object.assign(process.env, {
  WC_URL: 'https://woo.test', WC_KEY: 'k', WC_SECRET: 's',
  BOUTIQUE_HUB_URL: 'https://hub.test/functions/v1/boutique-site', BOUTIQUE_CLE_SITE: 'cle-site', BOUTIQUE_CLE_RAFRAICHIR: 'cle-rafraichir',
});

// Next fournit ces modules pendant le build ; ici, on note seulement ce qui est demandé
const rafraichis: string[] = [];
const charger = (Module as any)._load;
(Module as any)._load = function (nom: string, ...reste: unknown[]) {
  if (nom === 'server-only') return {};
  if (nom === 'next/cache') return { revalidateTag: (t: string) => rafraichis.push(`#${t}`), revalidatePath: (p: string, type?: string) => rafraichis.push(type ? `${p} (${type})` : p) };
  return charger.call(this, nom, ...reste);
};

const { check, finir } = compteur();
const memes = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
console.error = () => {};
console.warn = () => {};

const CAT = [{ id: 15, slug: 'cortisol', name: 'Cortisol' }, { id: 20, slug: 'proteine', name: 'Protéine' }];
const wooSimple = (id: number, plus = {}) => ({
  id, name: `Produit ${id}`, type: 'simple', price: '49.95', regular_price: '49.95', sale_price: '', permalink: `https://www.neoperformance.ca/produit/produit-${id}/`,
  description: '<p>Un&nbsp;bon <span>produit</span></p>', short_description: '', categories: [CAT[0]], images: [{ src: `https://www.neoperformance.ca/wp-content/uploads/${id}.jpg`, alt: '' }],
  attributes: [], status: 'publish', catalog_visibility: 'visible', stock_status: 'instock', ...plus,
});
const hubSimple = (numero: number, plus = {}) => ({
  numero, slug: `produit-${numero}`, nom: `Produit ${numero}`, description_html: '<p>Un&nbsp;bon <span>produit</span></p>', genre: 'physique', cache_grille: false, nom_option: null, seo_titre: null, seo_description: null,
  categories: [15], photos: [{ id: `p${numero}`, url: `https://photos.test/${numero}.webp`, alt: '', largeur: 900, hauteur: 900 }],
  variantes: [{ numero: null, nom: null, prix_cents: 4995, en_stock: true, photo_id: null }], ...plus,
});
const ISO_WOO = wooSimple(8, { name: 'ATP LAB ISO', permalink: 'https://www.neoperformance.ca/produit/iso/', type: 'variable', price: '49.95', regular_price: '', categories: [CAT[1]], attributes: [{ id: 0, name: 'Saveurs', variation: true, options: [] }] });
const ISO_FORMATS = [
  { id: 81, price: '49.95', attributes: [{ name: 'Saveurs', option: 'Chocolat' }], stock_status: 'outofstock', status: 'publish' },
  { id: 82, price: '59.95', attributes: [{ name: 'Saveurs', option: 'Vanille' }], stock_status: 'instock', status: 'publish' },
];
const ISO_HUB = hubSimple(8, { nom: 'ATP LAB ISO', slug: 'iso', nom_option: 'Saveurs', categories: [20], variantes: [
  { numero: 81, nom: 'Chocolat', prix_cents: 4995, en_stock: false, photo_id: null }, { numero: 82, nom: 'Vanille', prix_cents: 5995, en_stock: true, photo_id: null },
] });

let woo: any[] | 'panne' = [];
let formats: Record<number, any[]> = {};
let hub: any = 'panne';
let appels: { url: string; init: any }[] = [];
globalThis.fetch = (async (url: any, init: any) => {
  appels.push({ url: String(url), init });
  const u = new URL(String(url));
  if (u.host === 'hub.test') {
    if (hub === 'panne') throw new TypeError('Failed to fetch');
    if (hub === 500) return new Response('{}', { status: 500 });
    return Response.json({ ok: true, categories: CAT.map((c) => ({ numero: c.id, slug: c.slug, nom: c.name })), adresses: [], ...hub });
  }
  if (woo === 'panne') return new Response('', { status: 503 });
  const v = u.pathname.match(/products\/(\d+)\/variations$/);
  if (v) return Response.json(formats[Number(v[1])] ?? []);
  const page = Number(u.searchParams.get('page') ?? 1);
  return Response.json(woo.slice((page - 1) * 100, page * 100));
}) as typeof fetch;

const essai = async (faire: () => Promise<unknown>) => { try { return await faire(); } catch { return 'erreur'; } };

(async () => {
  const P = await import('../services/products');
  const { ldJson, offresLd } = await import('../lib/boutique/donneesStructurees');
  const route = await import('../app/api/boutique/rafraichir/route');
  const source = (s?: string) => { if (s) process.env.BOUTIQUE_CATALOGUE = s; else delete process.env.BOUTIQUE_CATALOGUE; appels = []; };

  console.log('WooCommerce, comme aujourd’hui');
  source();
  woo = [ISO_WOO, wooSimple(7), wooSimple(6, { catalog_visibility: 'hidden' })];
  formats = { 8: ISO_FORMATS };
  hub = { produits: [ISO_HUB, hubSimple(7)] };
  const parWoo = await P.getShopProducts();
  check('sans variable : WooCommerce seulement', !appels.some((a) => a.url.includes('hub.test')) && memes(parWoo.map((p) => p.slug), ['iso', 'produit-7']));
  woo = Array.from({ length: 101 }, (_, i) => wooSimple(500 - i));
  check('101 produits : les 101 sortent', (await P.getShopProducts()).length === 101);
  woo = [ISO_WOO];
  formats = { 8: [...ISO_FORMATS, { id: 83, price: '1.00', attributes: [{ name: 'Saveurs', option: 'Retirée' }], stock_status: 'outofstock', status: 'private' }] };
  check('un format retiré ne s’affiche pas', memes((await P.getShopProducts())[0].variations?.map((v) => v.label), ['Chocolat', 'Vanille']));
  woo = [wooSimple(7, { name: 'D3 &amp; K2' })];
  check('« &amp; » de WordPress : lu « & »', (await P.getShopProducts())[0].name === 'D3 & K2');
  woo = 'panne';
  check('WooCommerce en panne : liste vide, comme aujourd’hui', memes(await essai(P.getShopProducts), []));

  console.log('NEO Hub');
  source('hub');
  woo = [ISO_WOO, wooSimple(7)];
  formats = { 8: ISO_FORMATS };
  hub = { produits: [hubSimple(7), ISO_HUB, hubSimple(5, { cache_grille: true })] }; // le Hub ne trie pas comme Woo
  const parHub = await P.getShopProducts();
  const comparable = (l: any[]) => l.map(({ checkoutUrl: _c, image: _i, images, ...p }) => ({ ...p, images: images.length }));
  check('mêmes produits, mêmes champs, même ordre que par WooCommerce', memes(comparable(parHub), comparable(parWoo)));
  if (!memes(comparable(parHub), comparable(parWoo))) console.log(JSON.stringify(comparable(parHub), null, 1), JSON.stringify(comparable(parWoo), null, 1));
  check('les photos du Hub', parHub[1].image === 'https://photos.test/7.webp');
  const demande = appels[0];
  check('une seule lecture, avec la clé dans l’en-tête, jamais dans l’adresse', appels.length === 1 && demande.init.headers['x-boutique-cle'] === 'cle-site' && !demande.url.includes('cle-site'));
  check('gardée 60 secondes, avec l’étiquette du rafraîchissement', memes(demande.init.next, { revalidate: 60, tags: ['boutique'] }));
  hub = { produits: [hubSimple(7), hubSimple(5, { cache_grille: true })] };
  check('caché de la liste : absent de la grille, page ouverte et non indexée', memes((await P.getShopProducts()).map((p) => p.slug), ['produit-7']) && (await P.getProductBySlug('produit-5'))?.horsListe === true);
  check('produit normal : rien de plus', !('horsListe' in (await P.getProductBySlug('produit-7'))!));
  hub = { produits: [hubSimple(7, { photos: [], variantes: [{ numero: null, nom: null, prix_cents: 4995, en_stock: false, photo_id: null }] })] };
  const [sansPhoto] = await P.getShopProducts();
  check('en rupture, sans photo', sansPhoto.inStock === false && memes(sansPhoto.images, ['']));
  hub = { produits: [{ ...ISO_HUB, variantes: ISO_HUB.variantes.map((v: any) => ({ ...v, photo_id: v.nom === 'Vanille' ? 'p8' : null })) }] };
  check('la photo d’une saveur', memes((await P.getShopProducts())[0].variations?.map((v) => v.image ?? null), [null, 'https://photos.test/8.webp']));

  console.log('le Hub ne répond pas');
  for (const [nom, etat] of [['en panne', 'panne'], ['erreur 500', 500], ['0 produit', { produits: [] }], ['refus', { ok: false }], ['produits seulement cachés', { produits: [hubSimple(1, { cache_grille: true })] }]] as const) {
    hub = etat;
    check(`${nom} : WooCommerce prend le relais`, (await P.getShopProducts()).length === 2);
  }
  woo = 'panne'; hub = 'panne';
  check('les deux en panne : une erreur, pour garder la dernière page', (await essai(P.getShopProducts)) === 'erreur');
  woo = [];
  check('Hub en panne et WooCommerce vide : une erreur aussi', (await essai(P.getShopProducts)) === 'erreur');
  process.env.NEXT_PHASE = 'phase-production-build';
  check('pendant la construction du site : liste vide, la construction continue', memes(await essai(P.getShopProducts), []));
  delete process.env.NEXT_PHASE;

  console.log('anciennes adresses');
  hub = { produits: [hubSimple(7)], adresses: [{ de: 'vieux', vers: 'produit-7' }, { de: 'retire', vers: null }] };
  check('renommée : la nouvelle page', memes(await P.adresseRemplacee('vieux'), { vers: '/boutique/produit-7', pourDeBon: true }));
  check('retirée : la liste, pour le moment (elle peut revenir)', memes(await P.adresseRemplacee('retire'), { vers: '/boutique', pourDeBon: false }));
  check('inconnue : rien', (await P.adresseRemplacee('jamais-vue')) === null);
  hub = 'panne';
  check('Hub en panne : rien, pas d’erreur', (await essai(() => P.adresseRemplacee('vieux'))) === null);
  source();
  check('par WooCommerce : aucune lecture du Hub', (await P.adresseRemplacee('vieux')) === null && appels.length === 0);

  console.log('comparer avant la mise en ligne');
  const { comparerCatalogues } = await import('../lib/boutique/comparer');
  check('identiques : aucun écart', memes(comparerCatalogues(parWoo, parHub), []));
  const change = parHub.map((p) => (p.slug === 'iso' ? { ...p, price: '51.00', images: [], variations: p.variations!.map((v) => ({ ...v, inStock: true })) } : p));
  check('prix, photos et stock d’un format', memes(comparerCatalogues(parWoo, change).map((e) => `${e.produit} : ${e.quoi}`), ['ATP LAB ISO : prix', 'ATP LAB ISO : photos', 'ATP LAB ISO : format Chocolat']));
  check('SIIP : des photos en plus dans le Hub, pas un écart', memes(comparerCatalogues(parWoo, parHub.map((p) => ({ ...p, images: [...p.images, 'x'] }))), []));
  const invisibles = parWoo.map((p, i) => (i ? p : { ...p, images: [...p.images, p.images[0]], descriptionHtml: `${(p.descriptionHtml ?? '').replace(/></g, '>\n<')}\n`, variations: p.variations?.map((v) => ({ ...v, label: `${v.label} 5\u00a0$` })) }));
  const hubInvisibles = parHub.map((p) => (p.id === parWoo[0].id ? { ...p, variations: p.variations?.map((v) => ({ ...v, label: `${v.label} 5 $` })) } : p));
  check('photo en double, retours de ligne, espace insécable : pas un écart', memes(comparerCatalogues(invisibles, hubInvisibles), []));
  check('deux mots collés dans une description : un écart', memes(comparerCatalogues(parWoo.map((p) => ({ ...p, descriptionHtml: '<p>un <strong>deux</strong></p>' })), parHub.map((p, i) => ({ ...p, descriptionHtml: i ? '<p>un <strong>deux</strong></p>' : '<p>un<strong>deux</strong></p>' }))).map((e) => e.quoi), ['description']));
  check('absent d’un côté', memes(comparerCatalogues(parWoo, parHub.slice(1)).map((e) => e.quoi), ['absent du Hub']) && memes(comparerCatalogues(parWoo.slice(1), parHub).map((e) => e.quoi), ['absent de WooCommerce']));
  check('ordre différent', memes(comparerCatalogues(parWoo, [...parHub].reverse()).map((e) => e.quoi), ['ordre']));

  console.log('ce que Google lit');
  check('en stock', offresLd(parWoo[1], 'u').availability === 'https://schema.org/InStock');
  check('en rupture', offresLd({ ...parWoo[1], inStock: false }, 'u').availability === 'https://schema.org/OutOfStock');
  check('une saveur sur deux en stock : en stock', offresLd(parWoo[0], 'u').availability === 'https://schema.org/InStock' && offresLd(parWoo[0], 'u').lowPrice === '49.95');
  check('toutes les saveurs en rupture', offresLd({ ...parWoo[0], inStock: false }, 'u').availability === 'https://schema.org/OutOfStock');

  check('texte pour Google : ne peut pas fermer la balise', ldJson({ a: '</script><b>' }) === '{"a":"\\u003c/script>\\u003cb>"}');

  console.log('descriptions : rien ne peut s’exécuter');
  const { sanitizeDescriptionHtml: net } = await import('../lib/boutique/texte');
  const lien = (href: string) => `<a href="${href}" target="_blank" rel="noopener noreferrer">x</a>`;
  for (const bon of ['https://a.ca/?b=1&amp;c=2', '/boutique/iso', 'mailto:info@neoperformance.ca', 'tel:+15145551234', '#haut', 'www.a.ca/x']) check(`lien gardé : ${bon}`, net(`<a class="z" href="${bon}">x</a>`) === lien(bon));
  for (const mauvais of ['javascript:alert(1)', 'JaVa\tScript:alert(1)', 'javascript&#58;alert(1)', '&#106avascript:alert(1)', 'javascript&colon;alert(1)', 'java&Tab;script:alert(1)', ' data:text/html,x']) check(`lien retiré : ${mauvais}`, net(`<a href="${mauvais}">x</a>`) === '<a target="_blank" rel="noopener noreferrer">x</a>');
  check('guillemet dans un lien sans guillemets', net('<a href=/x"onmouseover="alert(1)>x</a>') === lien('/x&quot;onmouseover=&quot;alert(1)'));
  check('balise jamais fermée', net('<p>ok</p><img src=x onerror=alert(1) ') === '<p>ok</p>&lt;img src=x onerror=alert(1)');

  console.log('rafraîchir, demandé par le Hub');
  const demander = (cle?: string, corps: unknown = { slugs: ['iso'] }) => route.POST(new Request('https://x.test/api/boutique/rafraichir', { method: 'POST', headers: cle ? { 'x-boutique-cle': cle } : {}, body: JSON.stringify(corps) }));
  check('sans clé : 401', (await demander()).status === 401);
  check('mauvaise clé : 401', (await demander('autre')).status === 401);
  check('rien n’a été rafraîchi', rafraichis.length === 0);
  check('bonne clé : tout le catalogue', (await demander('cle-rafraichir')).status === 200 && memes(rafraichis, ['#boutique', '/boutique (layout)', '/api/products', '/sitemap.xml']));
  delete process.env.BOUTIQUE_CLE_RAFRAICHIR;
  check('variable absente : 401, même avec une clé vide', (await demander('')).status === 401 && (await demander('undefined')).status === 401);

  finir();
})();
