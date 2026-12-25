export {};
/*
 * Évaluation de reprise : où envoyer la cliente après un paiement, et quel
 * écran montrer selon le statut rendu par le serveur.
 * Lancer : npx tsx scripts/test-evaluation-reprise-helcim.ts
 */
import { ecranReserver, paiementIntrouvable, urlReserver } from '../lib/evaluation-reprise/reservation';
import { suiteCheckout } from '../lib/helcim/paiement';
import type { CheckoutReponse } from '../lib/evaluation-reprise/types';
import { compteur } from './outils/faux-navigateur';

const { check, finir } = compteur();

console.log('réponse de la vente');
const suite = (r: CheckoutReponse) => JSON.stringify(suiteCheckout(r));
check('Stripe : inchangé', suite({ client_secret: 'cs_1_secret' }) === '{"type":"stripe","clientSecret":"cs_1_secret"}');
check('simulation locale : inchangée', suite({ client_secret: 'mock_er__paye' }) === '{"type":"stripe","clientSecret":"mock_er__paye"}');
check('Helcim : fenêtre', suite({ processeur: 'helcim', checkout_token: 'chk', session_id: 'hlc_1' }) === '{"type":"helcim","checkoutToken":"chk","sessionId":"hlc_1"}');
check('déjà payé : aucune fenêtre', suite({ deja_paye: true, session_id: 'hlc_1' }) === '{"type":"merci","sessionId":"hlc_1"}');

console.log('page de réservation');
check('adresse', urlReserver('hlc_1') === '/evaluation-reprise/reserver?session_id=hlc_1', urlReserver('hlc_1'));
check('adresse échappée', urlReserver('a &') === '/evaluation-reprise/reserver?session_id=a%20%26', urlReserver('a &'));

console.log('écran selon le statut');
for (const s of ['payee', 'complete', 'statut_du_futur']) check(`${s} : payée`, ecranReserver(s) === 'payee');
for (const s of ['ouverte', 'expiree', 'open', 'expired']) check(`${s} : pas payée`, ecranReserver(s) === 'non_payee');
for (const s of ['en_attente', 'a_verifier']) check(`${s} : jamais annoncée payée`, ecranReserver(s) === 'en_attente');
check('remboursee', ecranReserver('remboursee') === 'remboursee');

console.log('erreurs');
for (const c of ['session_invalide', 'session_introuvable']) check(`${c} : introuvable`, paiementIntrouvable(c));
for (const c of ['verification_indisponible', 'erreur_serveur', 'reseau', 'trop_de_tentatives', '']) {
  check(`${c || 'sans code'} : une panne ne dit pas « introuvable »`, !paiementIntrouvable(c));
}

finir();
