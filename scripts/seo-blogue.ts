/**
 * SEO du blogue dans Sanity : titre SEO (60 caractères max), deux articles
 * liés par article, titres « h1 » du contenu convertis en « h2 » (la page
 * affiche déjà le titre de l'article en H1), et liens vers l'ancienne page
 * go.neoperformance.ca/rendezvousneo remplacés par /consultation.
 *
 * Par défaut, n'écrit rien : affiche ce qui changerait.
 *   npx tsx scripts/seo-blogue.ts            → aperçu
 *   npx tsx scripts/seo-blogue.ts --apply    → écrit dans Sanity (production)
 *
 * Requiert SANITY_API_WRITE_TOKEN dans .env.local. Relançable sans effet de bord.
 */
import { config } from 'dotenv';
config({ path: '.env.local' });
import { createClient } from '@sanity/client';

const APPLY = process.argv.includes('--apply');

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID!;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production';
const token = process.env.SANITY_API_WRITE_TOKEN;
if (APPLY && !token) {
  console.error('SANITY_API_WRITE_TOKEN manquant dans .env.local');
  process.exit(1);
}
const ANCIEN_RDV = /https?:\/\/go\.neoperformance\.ca\/rendezvousneo\/?/g;
const NOUVEAU_RDV = 'https://www.neoperformance.ca/consultation';

const client = createClient({ projectId, dataset, token, apiVersion: '2024-01-01', useCdn: false });

// slug → [titre SEO, [article lié 1, article lié 2]]
const PLAN: Record<string, [string, [string, string]]> = {
  'cortisol-detox-4-mythes-rythme-circadien': [
    'Cortisol detox : 4 mythes et ce qui aide vraiment',
    ['cortisol-viral-tiktok-mal-mesure', 'canicule-cortisol-chaleur-menace-metabolisme'],
  ],
  'perimenopause-prise-de-poids-5-mythes': [
    'Périménopause et prise de poids : 5 mythes à oublier',
    ['perimenopause-ventre-cortisol-prise-de-poids', 'perimenopause-40-ans-signes-meconnus'],
  ],
  'perimenopause-40-ans-signes-meconnus': [
    'Périménopause à 40 ans : les signes méconnus',
    ['perimenopause-pourquoi-consulter-naturopathe-avant-hormones', 'perimenopause-prise-de-poids-5-mythes'],
  ],
  'gonflement-ete-retention-eau-pas-graisse': [
    "Gonflement l'été : rétention d'eau ou graisse ?",
    ['canicule-cortisol-chaleur-menace-metabolisme', 'ton-microbiome-poids-science'],
  ],
  'peptides-hormones-femmes-2026-leviers-naturels': [
    'Peptides et hormones féminines : les leviers naturels',
    ['inflammaging-silencieuse', 'perimenopause-pourquoi-consulter-naturopathe-avant-hormones'],
  ],
  'canicule-cortisol-chaleur-menace-metabolisme': [
    'Canicule et cortisol : chaleur, stress et métabolisme',
    ['gonflement-ete-retention-eau-pas-graisse', 'mocktails-cortisol-ete-sans-alcool'],
  ],
  'perimenopause-pourquoi-consulter-naturopathe-avant-hormones': [
    'Périménopause : voir une naturopathe avant les hormones',
    ['perimenopause-40-ans-signes-meconnus', 'peptides-hormones-femmes-2026-leviers-naturels'],
  ],
  'cortisol-viral-tiktok-mal-mesure': [
    'Cortisol : pourquoi il est si souvent mal mesuré',
    ['cortisol-detox-4-mythes-rythme-circadien', 'cortisol-belly-mecanisme-graisse-abdominale'],
  ],
  'inflammaging-silencieuse': [
    "Inflammaging : l'inflammation silencieuse après 40 ans",
    ['ton-microbiome-poids-science', 'peptides-hormones-femmes-2026-leviers-naturels'],
  ],
  'marche-en-intervalles-hormones-femme-40-ans': [
    'Marche en intervalles et hormones des femmes de 40 ans',
    ['cortisol-belly-mecanisme-graisse-abdominale', 'perimenopause-ventre-cortisol-prise-de-poids'],
  ],
  'mocktails-cortisol-ete-sans-alcool': [
    'Mocktails sans alcool ni sucre ajouté pour ton cortisol',
    ['canicule-cortisol-chaleur-menace-metabolisme', 'cortisol-detox-4-mythes-rythme-circadien'],
  ],
  'la-resistance-a-linsuline-silencieuse-comment-la-reconnaitre-et-linverser-sans-regime': [
    "Résistance à l'insuline : la reconnaître et agir sans régime",
    ['ozempic-naturel-stimuler-glp-1-sans-injection', 'blocage-metabolique'],
  ],
  'ozempic-naturel-stimuler-glp-1-sans-injection': [
    'Ozempic naturel : stimuler ton GLP-1 sans injection',
    [
      'la-resistance-a-linsuline-silencieuse-comment-la-reconnaitre-et-linverser-sans-regime',
      'ton-microbiome-poids-science',
    ],
  ],
  'perimenopause-ventre-cortisol-prise-de-poids': [
    'Périménopause et ventre qui grossit : le rôle du cortisol',
    ['cortisol-belly-mecanisme-graisse-abdominale', 'perimenopause-prise-de-poids-5-mythes'],
  ],
  'ton-microbiome-poids-science': [
    'Microbiome et poids : ce que dit vraiment la science',
    ['ozempic-naturel-stimuler-glp-1-sans-injection', 'inflammaging-silencieuse'],
  ],
  'cortisol-belly-mecanisme-graisse-abdominale': [
    'Cortisol belly : comprendre la graisse abdominale tenace',
    ['perimenopause-ventre-cortisol-prise-de-poids', 'cortisol-viral-tiktok-mal-mesure'],
  ],
  'blocage-metabolique': [
    'Blocage métabolique après 40 ans : le guide complet',
    [
      'la-resistance-a-linsuline-silencieuse-comment-la-reconnaitre-et-linverser-sans-regime',
      'marche-en-intervalles-hormones-femme-40-ans',
    ],
  ],
};

interface Doc {
  _id: string;
  slug: string;
  title: string;
  seoTitle?: string;
  body?: {
    _key: string;
    _type: string;
    style?: string;
    markDefs?: { _key: string; href?: string }[];
    children?: { _key: string; text?: string }[];
  }[];
}

async function main() {
  const docs = await client.fetch<Doc[]>(
    `*[_type == "post" && defined(slug.current) && !(_id in path("drafts.**"))]{ _id, "slug": slug.current, title, seoTitle, body[]{ _key, _type, style, markDefs, children } }`
  );
  const idBySlug = new Map(docs.map((d) => [d.slug, d._id]));

  const manquants = Object.keys(PLAN).filter((s) => !idBySlug.has(s));
  const horsPlan = docs.filter((d) => !PLAN[d.slug]).map((d) => d.slug);
  if (manquants.length) throw new Error(`Slugs absents de Sanity : ${manquants.join(', ')}`);
  if (horsPlan.length) console.warn(`Articles sans plan (ignorés) : ${horsPlan.join(', ')}`);

  let tx = client.transaction();
  for (const d of docs) {
    const plan = PLAN[d.slug];
    if (!plan) continue;
    const [seoTitle, liens] = plan;
    if (seoTitle.length > 60) throw new Error(`Titre trop long (${seoTitle.length}) : ${seoTitle}`);
    if (/—/.test(seoTitle)) throw new Error(`Tiret cadratin interdit : ${seoTitle}`);

    const relatedPosts = liens.map((slug, i) => {
      const ref = idBySlug.get(slug);
      if (!ref) throw new Error(`Article lié introuvable : ${slug}`);
      return { _type: 'reference', _ref: ref, _key: `lie${i + 1}` };
    });
    const h1Blocks = (d.body ?? []).filter((b) => b._type === 'block' && b.style === 'h1');

    console.log(`\n${d.slug}`);
    console.log(`  titre SEO (${seoTitle.length}) : ${seoTitle}${d.seoTitle ? `   [avant : ${d.seoTitle}]` : ''}`);
    console.log(`  articles liés : ${liens.join(' | ')}`);
    if (h1Blocks.length) console.log(`  h1 dans le contenu → h2 : ${h1Blocks.length}`);

    // Liens et texte visible pointant vers l'ancienne page de rendez-vous.
    const liensRdv: Record<string, string> = {};
    for (const b of d.body ?? []) {
      for (const m of b.markDefs ?? []) {
        if (m.href && ANCIEN_RDV.test(m.href)) {
          liensRdv[`body[_key=="${b._key}"].markDefs[_key=="${m._key}"].href`] = m.href.replace(ANCIEN_RDV, NOUVEAU_RDV);
        }
        ANCIEN_RDV.lastIndex = 0;
      }
      for (const c of b.children ?? []) {
        if (c.text && ANCIEN_RDV.test(c.text)) {
          liensRdv[`body[_key=="${b._key}"].children[_key=="${c._key}"].text`] = c.text.replace(ANCIEN_RDV, NOUVEAU_RDV);
        }
        ANCIEN_RDV.lastIndex = 0;
      }
    }
    const nbRdv = Object.keys(liensRdv).length;
    if (nbRdv) console.log(`  liens rendezvousneo → /consultation : ${nbRdv}`);

    let patch = client.patch(d._id).set({ seoTitle, relatedPosts, ...liensRdv });
    for (const b of h1Blocks) patch = patch.set({ [`body[_key=="${b._key}"].style`]: 'h2' });
    tx = tx.patch(patch);
  }

  if (!APPLY) {
    console.log('\nAperçu seulement. Relancer avec --apply pour écrire dans Sanity.');
    return;
  }
  const res = await tx.commit();
  console.log(`\nÉcrit dans Sanity : ${res.results.length} articles.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
