export {};
/*
 * Avant de passer la boutique à NEO Hub : compare ce que la boutique afficherait par
 * WooCommerce et par le Hub. Lecture seule. Sort en erreur au moindre écart.
 * Lancer : npx tsx --env-file=.env.local scripts/comparer-catalogue.ts
 * Variables : WC_URL, WC_KEY, WC_SECRET, BOUTIQUE_HUB_URL, BOUTIQUE_CLE_SITE.
 */
import Module from 'node:module';

const charger = (Module as any)._load;
(Module as any)._load = function (nom: string, ...reste: unknown[]) {
  return nom === 'server-only' ? {} : charger.call(this, nom, ...reste);
};

(async () => {
  const { getShopProducts } = await import('../services/products');
  const { lireHub } = await import('../lib/boutique/hub');
  const { comparerCatalogues } = await import('../lib/boutique/comparer');
  delete process.env.BOUTIQUE_CATALOGUE; // getShopProducts lit alors WooCommerce, et rien d'autre
  const woo = await getShopProducts();
  if (!woo.length) throw new Error('WooCommerce ne rend aucun produit : comparaison impossible.');
  const hub = await lireHub();
  const compte = (l: typeof woo) => `${l.length} produits (${l.filter((p) => !p.variations).length} simples, ${l.filter((p) => p.variations).length} à formats), ${l.reduce((n, p) => n + p.images.filter(Boolean).length, 0)} photos, ${l.filter((p) => !p.inStock).length} en rupture`;
  console.log(`WooCommerce : ${compte(woo)}\nNEO Hub     : ${compte(hub)}\n`);
  const ecarts = comparerCatalogues(woo, hub);
  const court = (x: unknown) => { const t = JSON.stringify(x) ?? 'rien'; return t.length > 160 ? `${t.slice(0, 160)}…` : t; };
  for (const e of ecarts) console.log(`✗ ${e.produit} : ${e.quoi}${'woo' in e ? `\n    WooCommerce ${court(e.woo)}\n    NEO Hub     ${court(e.hub)}` : ''}`);
  console.log(ecarts.length ? `\n${ecarts.length} écart(s).` : 'Aucun écart.');
  process.exit(ecarts.length ? 1 : 0);
})().catch((e) => { console.error(e.message ?? e); process.exit(2); });
