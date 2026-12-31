/*
 * Fausse boutique en mémoire pour les tests des cartes-cadeaux et des codes promo :
 * WooCommerce, l'extension de cartes-cadeaux (PW), la connexion des clientes et la
 * caisse de NEO Hub. Aucun appel réseau : tout le reste lève une erreur.
 *
 * Les métas des lignes suivent la vraie API WooCommerce (WC_Data::update_meta_data) :
 * sans `id`, une seule méta par nom ; avec un `id` connu, la méta change de nom et de valeur.
 */
type Obj = Record<string, any>;

export const VARIABLES = {
  WC_URL: 'https://wc.test', WC_KEY: 'k', WC_SECRET: 's',
  NEXT_PUBLIC_SUPABASE_URL: 'https://auth.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
  BOUTIQUE_HUB_URL: 'https://hub.test/functions/v1/boutique-site', BOUTIQUE_CLE_SITE: 'cle-du-site',
  PAYMENT_PROVIDER: 'helcim', HELCIM_WEBHOOK_GRACE_MS: '0',
};

export const CARTE = 5531;
export const V360 = 55311;
export const V100 = 55312;
const PRODUITS: Obj[] = [
  { id: 101, name: 'Designs for Health Magnésium', price: '33.33', type: 'simple', categories: [{ id: 15 }] },
  { id: 102, name: 'ATP Lab Iso', price: '49.95', type: 'simple', categories: [{ id: 20 }] },
  { id: 103, name: 'Designs for Health Zinc', price: '12.99', type: 'simple', categories: [{ id: 15 }], on_sale: true },
  { id: 200, name: 'Bloc de suivis', price: '200.00', type: 'simple', categories: [{ id: 18 }] },
  { id: CARTE, name: 'Carte-cadeau NEO', price: '100.00', type: 'variable', categories: [{ id: 30 }] },
].map((p) => ({ on_sale: false, stock_status: 'instock', ...p }));
const VARIANTES: Obj[] = [
  { id: V360, price: '360.00', attributes: [{ option: '360 $' }] },
  { id: V100, price: '100.00', attributes: [{ option: '100 $' }] },
].map((v) => ({ on_sale: false, stock_status: 'instock', ...v }));

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const dollars = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

let suite = 9000;
/** WC_Data::update_meta_data */
function ecrireMetas(metas: Obj[], recues: Obj[] | undefined) {
  for (const m of recues ?? []) {
    const la = m.id ? metas.find((x) => x.id === m.id) : metas.find((x) => x.key === m.key);
    if (la) {
      if (!m.id) for (const x of metas.filter((x) => x.key === m.key && x !== la)) metas.splice(metas.indexOf(x), 1);
      la.key = m.key; la.value = m.value;
    } else {
      for (const x of metas.filter((x) => x.key === m.key)) metas.splice(metas.indexOf(x), 1);
      metas.push({ id: ++suite, key: m.key, value: m.value });
    }
  }
}

export function installerFausseBoutique() {
  const b = {
    commandes: new Map<string, Obj>(),
    /** Toutes les écritures et lectures WooCommerce, dans l'ordre. */
    appels: [] as Array<{ methode: string; chemin: string; corps?: any }>,
    /** Appels à la caisse du Hub, dans l'ordre. */
    caisse: [] as Obj[],
    entetes: [] as Array<{ url: string; cle: string | undefined }>,
    notes: [] as string[],
    cliente: false,
    coupons: {} as Record<string, Obj>,
    cartesPw: {} as Record<string, { id: string; balance: number; active?: boolean }>,
    debitsPw: 0,
    /** Réponse de la caisse par opération : un objet, une fonction, ou « panne ». */
    hub: {} as Record<string, 'panne' | Obj | ((corps: Obj) => 'panne' | Obj)>,
    /** Pour faire échouer une écriture : rend un statut HTTP, ou rien. */
    bloquer: (_methode: string, _chemin: string, _corps: any): number | void => {},
    /** Exécuté juste avant de répondre à une opération de la caisse (pour simuler deux appels en même temps). */
    pendant: undefined as undefined | ((op: string) => Promise<void> | void),
    ops: () => b.caisse.map((c) => c.op as string),
    meta: (id: string | number, cle: string) => b.commandes.get(String(id))?.meta_data.find((m: Obj) => m.key === cle)?.value,
    vider() {
      b.commandes.clear(); b.appels = []; b.caisse = []; b.entetes = []; b.notes = []; b.cliente = false; b.coupons = {}; b.cartesPw = {};
      b.debitsPw = 0; b.hub = {}; b.bloquer = () => {}; b.pendant = undefined;
    },
    /** Pose une commande telle que WooCommerce la rend. */
    poser(o: Obj): Obj {
      const cmd: Obj = { id: 1, status: 'pending', total: '100.00', date_paid: null, payment_method: 'helcim', billing: { email: 'cliente@exemple.test', first_name: 'Hélène', last_name: 'Côté' }, fee_lines: [], coupon_lines: [], ...o };
      cmd.meta_data = (o.meta_data ?? []).map((m: Obj) => ({ id: ++suite, ...m }));
      cmd.line_items = (o.line_items ?? [{ product_id: 102, quantity: 1 }]).map((l: Obj) => ({ id: ++suite, quantity: 1, variation_id: 0, subtotal: '0.00', total: '0.00', ...l, meta_data: (l.meta_data ?? []).map((m: Obj) => ({ id: ++suite, ...m })) }));
      b.commandes.set(String(cmd.id), cmd);
      return structuredClone(cmd);
    },
  };

  const prix = (l: Obj) => Number((VARIANTES.find((v) => v.id === l.variation_id) ?? PRODUITS.find((p) => p.id === l.product_id))?.price ?? 0);
  function calculer(o: Obj) {
    const lignes = o.line_items.reduce((s: number, l: Obj) => s + Number(l.total), 0);
    o.discount_total = dollars(o.line_items.reduce((s: number, l: Obj) => s + Number(l.subtotal) - Number(l.total), 0));
    o.total = dollars(lignes + o.fee_lines.reduce((s: number, f: Obj) => s + Number(f.total), 0));
  }

  function woo(methode: string, u: URL, corps: any): Response {
    const chemin = u.pathname.replace('/wp-json/wc/v3', '');
    const params = [...u.searchParams].filter(([k]) => !k.startsWith('consumer')).map(([k, v]) => `${k}=${v}`).join('&');
    const complet = params ? `${chemin}?${params}` : chemin;
    b.appels.push({ methode, chemin: complet, ...(corps ? { corps } : {}) });
    const bloque = b.bloquer(methode, complet, corps);
    if (bloque) return json({ code: 'panne', message: 'refusé' }, bloque);
    if (chemin === '/products') {
      const ids = u.searchParams.get('include')?.split(',').map(Number);
      const cat = Number(u.searchParams.get('category')) || 0;
      return json(PRODUITS.filter((p) => (!ids || ids.includes(p.id)) && (!cat || p.categories.some((c: Obj) => c.id === cat))));
    }
    if (chemin === `/products/${CARTE}/variations`) return json(VARIANTES);
    if (chemin === '/customers') return json([]);
    if (chemin === '/coupons') {
      if (methode === 'POST') { b.coupons[corps.code] = { id: ++suite, ...corps }; return json(b.coupons[corps.code]); }
      const c = b.coupons[String(u.searchParams.get('code')).toLowerCase()];
      return json(c ? [c] : []);
    }
    if (chemin.startsWith('/coupons/')) return json({});
    if (chemin === '/orders' && methode === 'GET') {
      const statut = u.searchParams.get('status');
      return json([...b.commandes.values()].filter((o) => !statut || o.status === statut));
    }
    if (chemin === '/orders') {
      const o: Obj = { id: ++suite, date_paid: null, created_via: 'rest-api', date_created_gmt: new Date().toISOString().slice(0, 19), fee_lines: [], coupon_lines: [], ...structuredClone(corps) };
      o.meta_data = []; ecrireMetas(o.meta_data, corps.meta_data);
      o.line_items = corps.line_items.map((l: Obj) => {
        const plein = dollars(prix(l) * l.quantity);
        const ligne = { id: ++suite, variation_id: 0, subtotal: plein, total: plein, ...l, meta_data: [] as Obj[] };
        ecrireMetas(ligne.meta_data, l.meta_data);
        return ligne;
      });
      for (const c of o.coupon_lines) {
        const regle = b.coupons[String(c.code).toLowerCase()];
        for (const l of o.line_items) if (!regle?.product_ids?.length || regle.product_ids.includes(l.product_id)) l.total = dollars(Number(l.total) - Number(l.subtotal) * Number(regle?.amount ?? 0) / 100);
      }
      calculer(o);
      b.commandes.set(String(o.id), o);
      return json(o, 201);
    }
    const [, id, suiteChemin] = /^\/orders\/(\d+)(\/notes)?$/.exec(chemin) ?? [];
    const o = b.commandes.get(id);
    if (!o) return json({ code: 'introuvable' }, 404);
    if (suiteChemin) { b.notes.push(corps.note); return json({}); }
    if (methode === 'PUT') {
      if (corps.status) o.status = corps.status;
      if (corps.set_paid) o.date_paid = '2026-12-30T10:00:00';
      if (corps.transaction_id) o.transaction_id = corps.transaction_id;
      ecrireMetas(o.meta_data, corps.meta_data);
      for (const l of corps.line_items ?? []) {
        const la = o.line_items.find((x: Obj) => x.id === l.id);
        if (!l.id) o.line_items.push({ id: ++suite, meta_data: [], ...l }); // sans id : une ligne de plus, comme en vrai
        else if (!la) return json({ code: 'woocommerce_rest_invalid_item_id' }, 400);
        else { for (const k of ['quantity', 'total', 'subtotal']) if (k in l) la[k] = l[k]; ecrireMetas(la.meta_data, l.meta_data); }
      }
      if (corps.fee_lines) { o.fee_lines.push(...corps.fee_lines); calculer(o); }
    }
    return json(structuredClone(o));
  }

  globalThis.fetch = (async (entree: any, init?: any) => {
    const u = new URL(typeof entree === 'string' || entree instanceof URL ? String(entree) : entree.url);
    const methode = init?.method ?? 'GET';
    const corps = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (u.host === 'auth.test') return b.cliente ? json({ id: 'u1', email: 'Cliente@exemple.test' }) : json({ message: 'non' }, 401);
    if (u.host === 'hub.test') {
      b.entetes.push({ url: String(u), cle: init?.headers?.['x-boutique-cle'] });
      b.caisse.push(corps);
      await b.pendant?.(corps.op);
      const r = b.hub[corps.op];
      const rendu = typeof r === 'function' ? r(corps) : r ?? {};
      if (rendu === 'panne') throw new TypeError('Failed to fetch');
      return json({ ok: true, ...rendu }, rendu.motif === 'invalide' ? 400 : 200); // comme le Hub
    }
    if (u.host !== 'wc.test') throw new Error(`Appel réseau interdit : ${u.host}`);
    if (u.pathname.includes('pw-gift-cards')) {
      if (methode === 'POST') { b.debitsPw++; b.appels.push({ methode, chemin: 'pw', corps }); return json({}); }
      const n = u.searchParams.get('number');
      return json(Object.entries(b.cartesPw).filter(([k]) => !n || k === n).map(([number, c]) => ({ pimwick_gift_card_id: c.id, number, balance: String(c.balance), active: c.active === false ? '0' : '1', expiration_date: null, recipient_email: 'cliente@exemple.test', order_item_id: null, create_date: null })));
    }
    return woo(methode, u, corps);
  }) as typeof fetch;
  return b;
}

/**
 * Capture les journaux du serveur : aucun numéro ni courriel ne doit y être. Les lignes des
 * tests eux-mêmes (voir `compteur`) passent toujours à l'écran.
 */
export function ecouterJournal() {
  const lignes: string[] = [];
  const vraie = console.error;
  const garder = (...a: unknown[]) => {
    const l = a.map(String).join(' ');
    if (/^\s*(✗|\d+ échec)/.test(l)) vraie(...a);
    else lignes.push(l);
  };
  console.error = garder;
  console.warn = garder;
  return { lignes };
}

export const requete = (corps: unknown) =>
  new Request('https://site.test/api', { method: 'POST', body: JSON.stringify(corps) }) as any;
