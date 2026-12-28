import type { GHLProduct } from '../../data/ghlProducts';

export interface EcartCatalogue { produit: string; quoi: string; woo?: unknown; hub?: unknown }

// Invisible à l'écran : retours de ligne entre les blocs, sorte d'espace
const espaces = (t = '') => t.replace(/\s+/g, ' ').trim();
const blocs = (h?: string) => espaces(h).replace(/ ?(<\/?(?:p|ul|ol|li|h3|h4|hr|br)>) ?/g, '$1');

/**
 * Ce qui changerait à l'écran en passant de WooCommerce à NEO Hub. Le Hub peut avoir plus
 * de photos : celles des formats ont été ajoutées à la galerie. Une photo en double dans
 * WooCommerce compte une fois.
 */
export function comparerCatalogues(woo: GHLProduct[], hub: GHLProduct[]): EcartCatalogue[] {
  const ecarts: EcartCatalogue[] = [];
  const parId = new Map(hub.map((p) => [p.id, p]));
  for (const w of woo) {
    const h = parId.get(w.id);
    if (!h) { ecarts.push({ produit: w.name, quoi: 'absent du Hub' }); continue; }
    const voir = (quoi: string, a: unknown, b: unknown) => {
      if (JSON.stringify(a) !== JSON.stringify(b)) ecarts.push({ produit: w.name, quoi, woo: a, hub: b });
    };
    voir('adresse', w.slug, h.slug);
    voir('nom', w.name, h.name);
    voir('prix', w.price, h.price);
    voir('stock', w.inStock, h.inStock);
    voir('catégorie', w.category, h.category);
    voir('catégories', [...(w.wcCategories ?? [])].sort(), [...(h.wcCategories ?? [])].sort());
    voir('description', blocs(w.descriptionHtml), blocs(h.descriptionHtml));
    voir('choix', w.variationLabel, h.variationLabel);
    const [avant, apres] = [w, h].map((p) => new Set(p.images.filter(Boolean)).size);
    if (apres < avant) ecarts.push({ produit: w.name, quoi: 'photos', woo: avant, hub: apres });
    const formats = new Map((h.variations ?? []).map((v) => [v.id, v]));
    for (const v of w.variations ?? []) {
      const f = formats.get(v.id);
      formats.delete(v.id);
      const vu = (x?: typeof v) => x && [espaces(x.label), x.price, x.inStock, Boolean(x.image)];
      voir(`format ${v.label}`, vu(v), vu(f));
    }
    for (const f of formats.values()) ecarts.push({ produit: w.name, quoi: `format ${f.label} absent de WooCommerce` });
  }
  const chezWoo = new Set(woo.map((p) => p.id));
  for (const h of hub) if (!chezWoo.has(h.id)) ecarts.push({ produit: h.name, quoi: 'absent de WooCommerce' });
  const communs = (l: GHLProduct[], autre: Set<string>) => l.map((p) => p.id).filter((id) => autre.has(id)).join();
  if (communs(woo, new Set(parId.keys())) !== communs(hub, chezWoo)) ecarts.push({ produit: '(liste)', quoi: 'ordre' });
  return ecarts;
}
