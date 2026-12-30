/*
 * Rabais par ligne de commande (lib/boutique/rabais.ts). Logique pure.
 * Lancer : npx tsx scripts/test-boutique-rabais.ts
 */
import { rabaisParLigne, repartir } from '../lib/boutique/rabais';
import { evaluateCoupon, lineKey, type PricedLine, type WCCoupon } from '../lib/coupon-rules';
import { compteur } from './outils/faux-navigateur';

const { check, finir } = compteur();
const memes = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const somme = (n: number[]) => n.reduce((s, x) => s + x, 0);
const ligne = (product_id: number, unitPrice: number, quantity = 1, plus: Partial<PricedLine> = {}): PricedLine => ({ product_id, unitPrice, quantity, onSale: false, categoryIds: [], ...plus });
const code = (c: Partial<WCCoupon>, lignes: PricedLine[]) => {
  const ev = evaluateCoupon({ id: 1, code: 'x', discount_type: 'percent', amount: '10', ...c }, lignes);
  return { rabais: ev.discount, lignes: ev.eligibleLineKeys, parArticle: c.discount_type === 'fixed_product' };
};
const totaux = (r: ReturnType<typeof rabaisParLigne>) => r.lignes.map((l) => l && [l.subtotal, l.total]);

console.log('repartir');
check('plus grands restes, au cent près', memes(repartir(100, [1, 1, 1], [100, 100, 100]), [34, 33, 33]), repartir(100, [1, 1, 1], [100, 100, 100]));
check('moins de cents que de lignes', somme(repartir(2, [5, 5, 5], [9, 9, 9])) === 2);
check('le trop-plein d’une ligne va aux autres', memes(repartir(20, [1, 1], [5, 100]), [5, 15]), repartir(20, [1, 1], [5, 100]));
check('jamais plus que les plafonds réunis', memes(repartir(500, [1, 1], [5, 10]), [5, 10]));
check('une ligne sans poids ne reçoit rien', memes(repartir(10, [0, 3], [50, 50]), [0, 10]));
check('rien à répartir', memes(repartir(0, [1], [10]), [0]));

console.log('code promo');
{
  const l = [ligne(101, 33.33), ligne(102, 49.95, 2)];
  const r = rabaisParLigne(l, { code: code({}, l) });
  check('10 % : 13,32 $ répartis, prix d’origine gardé', r.codeCents === 1332 && memes(totaux(r), [['33.33', '30.00'], ['99.90', '89.91']]), r);
  const x = [ligne(101, 33.33), ligne(5531, 100)];
  const ex = rabaisParLigne(x, { code: code({ excluded_product_ids: [5531] }, x) });
  check('ligne non admissible : envoyée comme avant (null)', ex.lignes[1] === null && ex.lignes[0]?.total === '30.00', ex);
  const m = [ligne(101, 10), ligne(102, 20), ligne(103, 30)];
  const fixe = rabaisParLigne(m, { code: code({ discount_type: 'fixed_cart', amount: '10' }, m) });
  check('montant sur le panier : exactement 10 $', fixe.codeCents === 1000 && somme(fixe.lignes.map((z) => Math.round((Number(z!.subtotal) - Number(z!.total)) * 100))) === 1000, fixe);
  const deuxPrix = [ligne(101, 12.99), ligne(102, 200)];
  const parArt = rabaisParLigne(deuxPrix, { code: code({ discount_type: 'fixed_product', amount: '20' }, deuxPrix) });
  check('20 $ par article : jamais plus que le prix d’un article, le reste ne passe pas aux autres', memes(totaux(parArt), [['12.99', '0.00'], ['200.00', '180.00']]), totaux(parArt));
  const gros = rabaisParLigne(m, { code: code({ discount_type: 'fixed_cart', amount: '500' }, m) });
  check('montant plus grand que le panier : tout à 0 $, jamais négatif', gros.lignes.every((z) => z!.total === '0.00') && gros.codeCents === 6000, gros);
  const u = [ligne(101, 5), ligne(102, 50, 3)];
  const parArticle = rabaisParLigne(u, { code: code({ discount_type: 'fixed_product', amount: '4' }, u) });
  check('montant par article : 4 $ par unité', memes(totaux(parArticle), [['5.00', '1.00'], ['150.00', '138.00']]), parArticle);
  const petit = [ligne(101, 5), ligne(102, 100)];
  const debord = rabaisParLigne(petit, { code: code({ discount_type: 'fixed_product', amount: '10' }, petit) });
  check('par article : une ligne ne descend pas sous 0 $, et son trop-plein est perdu', memes(totaux(debord), [['5.00', '0.00'], ['100.00', '90.00']]), debord);
  const demi = [ligne(101, 49.95)];
  check('demi-cent arrondi vers le haut (4,995 → 5,00)', rabaisParLigne(demi, { code: code({}, demi) }).codeCents === 500);
  const zero = [ligne(101, 20)];
  check('code sans rabais (livraison gratuite) : lignes comme avant', rabaisParLigne(zero, { code: code({ amount: '0' }, zero) }).lignes[0] === null);
}

console.log('rabais client de 13 %');
{
  const l = [ligne(101, 33.33), ligne(102, 49.95, 2)];
  const r = rabaisParLigne(l, { client: new Set([101]) });
  check('seulement sur ses produits', r.clientCents === 433 && memes(totaux(r), [['33.33', '29.00'], null]), r);
  const deux = rabaisParLigne(l, { code: code({}, l), client: new Set([101]) });
  check('cumulé : chacun sur le prix d’origine', deux.codeCents === 1332 && deux.clientCents === 433 && memes(totaux(deux), [['33.33', '25.67'], ['99.90', '89.91']]), deux);
  const plein = [ligne(101, 50)];
  const borne = rabaisParLigne(plein, { code: code({ discount_type: 'fixed_cart', amount: '48' }, plein), client: new Set([101]) });
  check('cumulé : jamais plus que le prix de la ligne', borne.lignes[0]?.total === '0.00' && borne.codeCents === 4800 && borne.clientCents === 200, borne);
  check('aucun rabais : toutes les lignes comme avant', rabaisParLigne(l, {}).lignes.every((x) => x === null));
}

console.log('au hasard : 3 000 paniers');
{
  let ok = true; let exemple: unknown;
  let graine = 7; const h = (n: number) => { graine = (graine * 16807) % 2147483647; return graine % n; };
  for (let i = 0; i < 3000 && ok; i++) {
    const l = Array.from({ length: 1 + h(6) }, (_, k) => ligne(100 + k, (1 + h(20000)) / 100, 1 + h(4), { onSale: h(4) === 0 }));
    const c = { discount_type: ['percent', 'fixed_cart', 'fixed_product'][h(3)], amount: String(1 + h(60)), exclude_sale_items: h(2) === 0 };
    const ev = code(c, l);
    const client = new Set(l.filter(() => h(2)).map((x) => x.product_id));
    const r = rabaisParLigne(l, { code: ev, client });
    const enleve = r.lignes.map((x) => (x ? Math.round(Number(x.subtotal) * 100) - Math.round(Number(x.total) * 100) : 0));
    ok = somme(enleve) === r.codeCents + r.clientCents
      && r.codeCents === Math.round(ev.rabais * 100 + 1e-6)
      && r.lignes.every((x, k) => !x || (Number(x.total) >= 0 && Number(x.subtotal) === Math.round(l[k].unitPrice * 100) * l[k].quantity / 100))
      && r.lignes.every((x, k) => !x || client.has(l[k].product_id) || ev.lignes.includes(lineKey(l[k])));
    if (!ok) exemple = { l, c, r };
  }
  check('la somme des lignes = le rabais du panier, jamais sous 0 $', ok, exemple);
}
finir();
