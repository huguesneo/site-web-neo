export {};
/*
 * Commande payée au complet par une carte-cadeau, vue du navigateur (lib/boutique/gratuite.ts) :
 * sans réponse claire, on garde la même commande et on la redemande, jamais une deuxième.
 * Lancer : npx tsx scripts/test-boutique-gratuite.ts
 */
import { compteur } from './outils/faux-navigateur';
import { finirCommandeGratuite, memeEssai } from '../lib/boutique/gratuite';

const { check, finir } = compteur();
const rep = (statut: number, corps: unknown) => async () => new Response(typeof corps === 'string' ? corps : JSON.stringify(corps), { status: statut });

(async () => {
  let demande: any;
  const ok = await finirCommandeGratuite(12, (async (u: string, i: any) => { demande = { u, corps: JSON.parse(i.body) }; return rep(200, { approved: true })(); }) as any);
  check('approuvée', ok.etat === 'payee' && demande.u === '/api/checkout/complete-free-order' && demande.corps.orderId === 12, { ok, demande });
  const deja = await finirCommandeGratuite(12, rep(400, { error: 'Cette commande est déjà payée.', paid: true }) as any);
  check('déjà payée : un succès, la première réponse s’était perdue', deja.etat === 'payee', deja);
  const non = await finirCommandeGratuite(12, rep(402, { error: 'Le solde a changé.' }) as any);
  check('refusée : la phrase du serveur, on recommence à neuf', non.etat === 'refusee' && non.erreur === 'Le solde a changé.', non);
  for (const [nom, f] of [
    ['502 du serveur', rep(502, { error: 'Réessaie.' })],
    ['délai dépassé, réponse illisible', rep(504, '<html>')],
    ['réseau coupé', async () => { throw new TypeError('Failed to fetch'); }],
  ] as const) {
    const r = await finirCommandeGratuite(12, f as any);
    check(`${nom} : incertain`, r.etat === 'incertaine' && !!r.erreur, r);
  }
  const essai = { orderId: 12, giftApplied: 40, cle: 'A' };
  check('même panier : la même commande', memeEssai(essai, 'A')?.orderId === 12);
  check('panier changé, ou rien en attente : une nouvelle', memeEssai(essai, 'B') === null && memeEssai(null, 'A') === null);
  finir();
})();
