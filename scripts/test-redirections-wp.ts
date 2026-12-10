// Vérifie que chaque URL de l'ancien post-sitemap WordPress trouve une
// redirection 301 dans le middleware. Usage :
//   curl -s https://wp.neoperformance.ca/post-sitemap.xml -o /tmp/post-sitemap.xml
//   npx tsx scripts/test-redirections-wp.ts /tmp/post-sitemap.xml
import { readFileSync } from 'fs';
import { normalizeForLookup } from '../middleware';

const xml = readFileSync(process.argv[2], 'utf8');
const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
  new URL(m[1]).pathname.replace(/\/+$/, '') || '/'
);

let manquantes = 0;
for (const p of paths) {
  const cible = p === '/blogue' ? '/blog' : normalizeForLookup(p);
  if (!cible) manquantes++;
  console.log(`${cible ? 'OK ' : 'MANQUE'}  ${decodeURIComponent(p)}  ->  ${cible ?? '-'}`);
}
console.log(`\n${paths.length} URL, ${manquantes} sans redirection`);
process.exit(manquantes ? 1 : 0);
