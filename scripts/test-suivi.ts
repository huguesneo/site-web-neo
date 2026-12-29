/*
 * Tests de la page « Suivre ton colis » (lib/suivi.ts).
 * Lancer : npx tsx scripts/test-suivi.ts
 */
import { lienTransporteur, lireSuivi } from '../lib/suivi';

let failures = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) console.log(`  ✓ ${name}`);
  else {
    failures++;
    console.error(`  ✗ ${name}`, detail !== undefined ? JSON.stringify(detail) : '');
  }
}
const CLE = 'a'.repeat(32);
let appels: Array<{ url: string; corps: unknown; cle: string }> = [];
function hub(reponse: unknown, status = 200) {
  appels = [];
  globalThis.fetch = (async (url: string, o: RequestInit) => {
    appels.push({ url, corps: JSON.parse(String(o.body)), cle: (o.headers as Record<string, string>)['x-boutique-cle'] });
    return new Response(JSON.stringify(reponse), { status });
  }) as typeof fetch;
}

async function main() {
  process.env.BOUTIQUE_HUB_URL = 'https://hub.invalid/boutique-site';
  process.env.BOUTIQUE_CLE_SITE = 'secret';

  console.log('lireSuivi');
  hub({ ok: true, suivi: { etat: 'suivi', transporteur: 'GLS', numero: 'P1', expedie_le: null } });
  const r = await lireSuivi(CLE);
  check('colis trouvé', r.type === 'ok' && r.suivi.numero === 'P1', r);
  check('demande le suivi au Hub, avec la clé du serveur', appels.length === 1 && JSON.stringify(appels[0].corps) === JSON.stringify({ op: 'suivi', cle: CLE }) && appels[0].cle === 'secret', appels);
  hub({ ok: true, suivi: null });
  check('clé inconnue', (await lireSuivi(CLE)).type === 'inconnu');
  for (const faux of ['8396', 'A'.repeat(32), `${CLE}0`, '']) {
    hub({ ok: true, suivi: null });
    check(`clé mal formée « ${faux.slice(0, 6)}… » : inconnue, sans déranger le Hub`, (await lireSuivi(faux)).type === 'inconnu' && appels.length === 0);
  }
  hub({ ok: false }, 500);
  check('Hub en panne : ne dit jamais que le lien est mauvais', (await lireSuivi(CLE)).type === 'panne');
  globalThis.fetch = (async () => { throw new Error('réseau'); }) as typeof fetch;
  check('réseau en panne', (await lireSuivi(CLE)).type === 'panne');

  console.log('lienTransporteur');
  check('GLS', lienTransporteur('GLS', 'P 1') === 'https://gls-group.com/CA/fr/expedier-et-recevoir/suivre-un-envoi/?match=P%201', lienTransporteur('GLS', 'P 1'));
  check('UPS', lienTransporteur('ups', '1Z9') === 'https://www.ups.com/track?loc=fr_CA&tracknum=1Z9');
  check('ICS : sa page de suivi, le numéro se copie', lienTransporteur('ICS', 'N1') === 'https://www.icscourier.ca/online-services/parcel-tracking.aspx');
  check('transporteur inconnu : aucun lien inventé', lienTransporteur('Autre', 'N1') === null);

  if (failures > 0) {
    console.error(`\n${failures} test(s) en échec.`);
    process.exit(1);
  }
  console.log('\nTous les tests passent.');
}
main();
