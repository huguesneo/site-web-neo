/**
 * Textes et catégories d'un produit, les mêmes pour WooCommerce et pour NEO Hub.
 */
import { SHOP_CATEGORY_RULES, SHOP_DEFAULT_CATEGORY, ShopCategory } from '../../constants';

export const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// Entités HTML courantes de WooCommerce (« &nbsp; », « &amp; », « &#8217; »…).
// Les espaces insécables deviennent des espaces normales.
const ENTITES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»',
  hellip: '…', ndash: '-', mdash: '-', eacute: 'é', egrave: 'è', agrave: 'à',
};
export function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, nom) => ENTITES[nom.toLowerCase()] ?? m)
    .replace(/\u00a0/g, ' ');
}

export function stripHtml(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.)])/g, '$1') // pas d'espace avant la virgule, le point ou la parenthèse fermante
    .replace(/\(\s+/g, '(')
    .trim();
}

// Balises conservées pour un rendu formaté ; tout le reste est « déballé ».
const ALLOWED_TAGS = new Set([
  'H3', 'H4', 'P', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'A', 'BR', 'HR',
]);

// Un navigateur décode les entités et ignore tabulations et retours dans un lien :
// on fait pareil avant de regarder le protocole.
function lienSur(href: string): boolean {
  const lu = href
    .replace(/&#x([0-9a-f]+);?/gi, (_m, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);?/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&colon;/gi, ':')
    .replace(/&(tab|newline);/gi, '')
    .replace(/[\u0000-\u0020\u007f-\u00a0]/g, '');
  const protocole = lu.match(/^([^/?#]*?):/)?.[1];
  return protocole === undefined || /^(https?|mailto|tel)$/i.test(protocole);
}
const attribut = (v: string) => v.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Assainit le HTML de description WooCommerce, côté serveur, SANS dépendance
 * lourde (jsdom plantait dans le runtime serverless de Netlify → 500). Ne garde
 * qu'un sous-ensemble de balises sûres, retire tous les attributs (sauf
 * href/title sur <a>), supprime script/style et commentaires, et neutralise ce qui
 * pourrait s'exécuter (lien « javascript: », guillemet égaré, balise jamais fermée).
 */
export function sanitizeDescriptionHtml(html: string): string {
  if (!html) return '';
  // 1) Retire entièrement les blocs script/style (balise + contenu) et les commentaires.
  let out = html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // 2) Traite chaque balise : garde les balises autorisées (attributs retirés,
  //    sauf href/title sur <a>), « déballe » les autres en conservant leur texte.
  const unquote = (v: string) => v.replace(/^['"]|['"]$/g, '');
  out = out.replace(
    /<(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|</g,
    (_m: string, slash: string, tag: string | undefined, attrs: string) => {
      if (!tag) return '&lt;';                          // « < » seul, ou balise jamais fermée
      const TAG = tag.toUpperCase();
      if (!ALLOWED_TAGS.has(TAG)) return '';            // déballe : texte conservé
      if (slash) return `</${tag.toLowerCase()}>`;
      if (TAG === 'A') {
        const href = attrs.match(/\bhref\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i);
        const title = attrs.match(/\btitle\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i);
        let a = '<a';
        if (href && lienSur(unquote(href[1]))) a += ` href="${attribut(unquote(href[1]))}"`;
        if (title) a += ` title="${attribut(unquote(title[1]))}"`;
        return a + ' target="_blank" rel="noopener noreferrer">';
      }
      return `<${tag.toLowerCase()}>`;                  // autres balises : attributs retirés
    }
  );

  // 3) Espaces insécables (« &nbsp; ») → espaces normales.
  out = out.replace(/&nbsp;|&#160;|\u00a0/gi, ' ');

  // 4) Retire les <hr> en tête/queue (comme l'ancien rendu).
  return out.replace(/^(\s*<hr>\s*)+/i, '').replace(/(\s*<hr>\s*)+$/i, '').trim();
}

export function resolveCategory(p: { categories?: Array<{ name: string }> }): ShopCategory {
  const tags = new Set((p.categories ?? []).map((c) => normalize(c.name)));
  for (const rule of SHOP_CATEGORY_RULES) {
    if (rule.wcTags.some((t) => tags.has(normalize(t)))) return rule.category;
  }
  return SHOP_DEFAULT_CATEGORY;
}
