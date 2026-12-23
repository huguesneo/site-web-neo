export {};
/*
 * Page de remerciement : « bienvenue » seulement quand la vente tient.
 * Lancer : npx tsx scripts/test-continuite-merci.ts
 */
import { ecranMerci, texteVerification } from '../lib/continuite/merci';
import { compteur } from './outils/faux-navigateur';

const { check, finir } = compteur();
const s = (statut: string, paiement?: string, type?: string) =>
  ({ statut, paiement, type, palier: null, duree: null, date_premier_paiement: null }) as any;
const tout = (x: any) => { const t = texteVerification(x); return [t.titre, ...t.lignes].join(' '); };

console.log('quel écran');
check('complete : bienvenue', ecranMerci(s('complete')) === 'bienvenue');
for (const x of ['ouverte', 'expiree', 'open', 'expired']) check(`${x} : pas terminé`, ecranMerci(s(x)) === 'non_termine');
for (const x of ['a_verifier', 'statut_du_futur', '', 'COMPLETE', undefined, null, 3] as any[]) {
  check(`${x} : à vérifier, jamais bienvenue`, ecranMerci(s(x)) === 'a_verifier');
}

console.log('ce que dit l’écran « à vérifier »');
const recu = tout(s('a_verifier', 'recu', 'abonnement'));
check('payé : reçu, abonnement peut-être déjà actif, l’équipe la contacte, ne repaie pas', /paiement a été reçu/i.test(recu) && /déjà un abonnement actif/.test(recu) && /équipe va te contacter/.test(recu) && /Ne repaie pas/.test(recu) && /info@neoperformance\.ca/.test(recu), recu);
const carte = tout(s('a_verifier', 'recu', 'a_la_carte'));
check('rencontre à la carte : aucun mot d’un abonnement', !/abonnement/.test(carte) && /Ne repaie pas/.test(carte), carte);
const aucun = tout(s('a_verifier', 'aucun', 'abonnement'));
check('carte à 0 $ : aucun mot d’un paiement', !/pai|pay/i.test(aucun) && /carte a été enregistrée/.test(aucun) && /info@neoperformance\.ca/.test(aucun), aucun);
const rembourse = tout(s('a_verifier', 'rembourse'));
check('remboursé : dit, et rien d’activé', /remboursé/.test(rembourse) && /activé/.test(rembourse) && !/Ne repaie pas/.test(rembourse), rembourse);
for (const p of ['inconnu', undefined, 'autre', 3] as any[]) {
  const t = tout(s('a_verifier', p));
  check(`${p} : ni payé ni pas payé`, !/reçu|débité|remboursé/.test(t) && /Ne repaie pas/.test(t) && /info@neoperformance\.ca/.test(t), t);
}
for (const x of [recu, carte, aucun, rembourse]) check('jamais bienvenue ni confirmée', !/bienvenue|confirmée|merci/i.test(x), x);

finir();
