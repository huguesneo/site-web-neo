/**
 * Rabais écrits ligne par ligne sur la commande (cartes et codes tenus par NEO Hub).
 * WooCommerce ne connaît plus les codes : on lui donne le prix de chaque ligne avant
 * (`subtotal`) et après rabais (`total`), et il calcule les taxes sur le bon montant.
 * Logique pure, aucun réseau. Tout se compte en cents.
 */
import { CLIENT_DISCOUNT_RATE } from '../../constants';
import { lineKey, type PricedLine } from '../coupon-rules';

// La petite marge rattrape les demi-cents que les nombres à virgule arrondissent mal (4,995).
const enCents = (dollars: number) => Math.round(dollars * 100 + 1e-6);
const enDollars = (cents: number) => (cents / 100).toFixed(2);
const somme = (n: number[]) => n.reduce((s, x) => s + x, 0);

/**
 * Répartit un montant selon des poids, au cent près (plus grands restes), sans dépasser
 * le plafond d'une ligne : ce qui déborde va aux autres.
 */
export function repartir(total: number, poids: number[], plafonds: number[]): number[] {
  const parts = poids.map(() => 0);
  let reste = Math.min(total, somme(plafonds.filter((_, i) => poids[i] > 0)));
  while (reste > 0) {
    const libres = poids.map((_, i) => i).filter((i) => poids[i] > 0 && parts[i] < plafonds[i]);
    const poidsLibres = somme(libres.map((i) => poids[i]));
    const voulus = libres.map((i) => ({ i, exact: (reste * poids[i]) / poidsLibres }));
    let arrondi = reste - somme(voulus.map((v) => Math.floor(v.exact)));
    const donner = (i: number, cents: number) => {
      const c = Math.min(cents, plafonds[i] - parts[i]);
      parts[i] += c;
      reste -= c;
    };
    for (const v of voulus) donner(v.i, Math.floor(v.exact));
    for (const v of voulus.sort((a, b) => (b.exact % 1) - (a.exact % 1))) if (arrondi-- > 0) donner(v.i, 1);
  }
  return parts;
}

export interface Rabais {
  /** Le code promo : rabais du panier en dollars et lignes admissibles (voir evaluateCoupon). */
  code?: { rabais: number; lignes: string[]; parArticle: boolean };
  /** Le rabais client de 13 % : les produits qui y ont droit. */
  client?: Set<number>;
}

/** Une entrée par ligne, dans le même ordre ; null = aucun rabais, la ligne part comme d'habitude. */
export function rabaisParLigne(lignes: PricedLine[], { code, client }: Rabais): {
  lignes: Array<{ subtotal: string; total: string } | null>;
  codeCents: number;
  clientCents: number;
} {
  const prix = lignes.map((l) => enCents(l.unitPrice) * l.quantity);
  const duCode = repartir(
    enCents(code?.rabais ?? 0),
    lignes.map((l, i) => (code?.lignes.includes(lineKey(l)) ? (code.parArticle ? l.quantity : prix[i]) : 0)),
    prix,
  );
  // Chaque rabais se calcule sur le prix d'origine ; à deux, ils ne dépassent jamais ce prix.
  const admis = lignes.map((l, i) => (client?.has(l.product_id) ? prix[i] : 0));
  const duClient = repartir(enCents((somme(admis) / 100) * CLIENT_DISCOUNT_RATE), admis, prix.map((p, i) => p - duCode[i]));
  return {
    lignes: prix.map((p, i) => (duCode[i] + duClient[i] > 0 ? { subtotal: enDollars(p), total: enDollars(p - duCode[i] - duClient[i]) } : null)),
    codeCents: somme(duCode),
    clientCents: somme(duClient),
  };
}
