/*
  Simulation locale de Léo sur Helcim : NEXT_PUBLIC_LEO_MOCK=1. Jamais sur
  Netlify ; le test sur NODE_ENV (figé au build) l'empêche de toute façon.

  Elle remplace `fetch` pour les endpoints ci-dessous et la fenêtre Helcim par
  une fausse : tout le reste (fenetre.ts, paiement.ts, blocage.ts, les pages)
  est le vrai code. À supprimer, avec ses `import`, quand Léo est ouvert.

  /abonnement-leo, par l'adresse (au chargement) :
    - (rien)            : vendu par Helcim
    - ?simule=stripe    : Léo fermé, formulaires GHL (ajouter &essai=1 pour l'essai)
    - ?simule=panne     : leo-offre en erreur
    - ?simule=lent      : leo-offre répond après 8 s
    Recharger avec ?simule=panne pendant que la fenêtre est ouverte : jamais GHL
  puis par le courriel :
    - « +409 » / « +formulaire » / « +dejapaye » / « +serveur »
    - sinon la fausse fenêtre s'ouvre : payer, carte refusée, fermer, ou payer
      sans confirmation (« Ne repaie pas »)

  /abonnement/carte?t=… :
    - leo               : active, offre de 50 % disponible
    - leo-annuel        : pareil, 279,99 $ par an
    - leo-sans-offre    : active, offre déjà prise
    - leo-409           : l'offre est refusée
    - leo-perdue        : offre acceptée, mais la première réponse se perd
    - leo-retard / leo-suspendu / leo-programmee / leo-verification
    - leo-ancien        : le serveur d'avant le lot 4 (ni produit, ni offre)
    - continuite        : NEO Continuité, pour comparer
  Recharger la page remet le scénario à zéro.

  /continuite/merci?session_id=… :
    - mock_leo_complete / mock_leo_ouverte / mock_leo_a_verifier
*/
import type { Abonnement } from '@/lib/abonnement/logique';

type Faux = { statut: number; corps: unknown } | 'panne';

const ok = (corps: unknown): Faux => ({ statut: 200, corps });
const non = (statut: number, message: string, erreur = 'erreur_serveur'): Faux => ({ statut, corps: { erreur, message } });
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

const OFFRE = [
  { formule: 'mensuel', intervalle_mois: 1, montant_cents: 2999, total_cents: 3448 },
  { formule: 'annuel', intervalle_mois: 12, montant_cents: 27999, total_cents: 32192 },
];

async function leoOffre(): Promise<Faux> {
  const cas = new URLSearchParams(window.location.search).get('simule');
  if (cas === 'panne') return non(502, 'Panne simulée.');
  if (cas === 'lent') await attendre(8000);
  return ok({ processeur: cas === 'stripe' ? 'stripe' : 'helcim', offre: OFFRE });
}

function leoCheckout({ courriel }: { courriel: string }): Faux {
  if (courriel.includes('+409')) {
    return non(409, 'Léo ne peut pas être activé avec ce courriel. Si tu as déjà Léo, ouvre ton abonnement dans l’app NEO. Sinon, utilise le courriel de ton compte NEO ou écris-nous.', 'courriel_non_admissible');
  }
  if (courriel.includes('+formulaire')) return ok({ formulaire: true });
  if (courriel.includes('+dejapaye')) return ok({ deja_paye: true, session_id: 'mock_leo_complete' });
  if (courriel.includes('+serveur')) return non(502, 'Une erreur est survenue. Réessayez dans un instant ou écrivez-nous à info@neoperformance.ca.');
  return ok({ processeur: 'helcim', checkout_token: 'mock_leo', session_id: 'mock_leo_complete' });
}

// ── La page « nouvelle carte / annuler » ──

const comptes: Record<string, Abonnement> = {};

function compte(jeton: string): Abonnement {
  if (comptes[jeton]) return comptes[jeton];
  const total = jeton === 'leo-annuel' ? 32192 : 3448;
  const date = '2027-01-28';
  const carte = { marque: 'Visa', quatre: '4242', expiration: '01/28' };
  const paiements = [{ date: jeton === 'leo-annuel' ? '2026-01-28' : '2026-12-28', montant_cents: total }];
  const leo: Abonnement = {
    produit: 'leo', forfait: 'Léo', statut: 'actif', carte, montant_du_cents: 0, en_verification: false,
    annulation: { possible: true, fin: date }, paiements,
    prochain_paiement: { date, montant_cents: total },
    offre_50: { disponible: true, date, montant_cents: total / 2 },
  };
  const sansOffre = { disponible: false, date: null, montant_cents: null };
  const cas: Record<string, Abonnement> = {
    'leo-sans-offre': { ...leo, offre_50: sansOffre },
    'leo-retard': { ...leo, statut: 'en_retard', montant_du_cents: total, prochain_paiement: null, offre_50: sansOffre },
    'leo-suspendu': { ...leo, statut: 'suspendu', montant_du_cents: total, annulation: { possible: true, fin: '2026-01-01' }, prochain_paiement: null, offre_50: sansOffre },
    'leo-programmee': { ...leo, annulation: { possible: false, fin: date }, prochain_paiement: null, offre_50: sansOffre },
    'leo-verification': { ...leo, en_verification: true, annulation: { possible: false, fin: null }, offre_50: sansOffre },
    'leo-ancien': { ...leo, produit: undefined, prochain_paiement: undefined, offre_50: undefined },
    continuite: { ...leo, produit: 'continuite', forfait: 'NEO Continuité · Mensuel', offre_50: sansOffre },
  };
  return (comptes[jeton] = cas[jeton] ?? leo);
}

function abonnementCarte({ jeton, action }: { jeton: string; action: string }): Faux {
  const a = compte(jeton);
  if (action === 'lire') return ok({ ok: true, ...a });
  if (action === 'ouvrir') return ok({ processeur: 'helcim', checkout_token: 'mock_leo', session_id: 'mock_leo_carte' });
  if (action === 'annuler') {
    comptes[jeton] = { ...a, annulation: { possible: false, fin: a.annulation.fin }, prochain_paiement: null, offre_50: { disponible: false, date: null, montant_cents: null } };
    return ok({ ok: true });
  }
  const dejaPrise = !a.offre_50?.disponible;
  if (jeton === 'leo-409') {
    comptes[jeton] = { ...a, offre_50: { disponible: false, date: null, montant_cents: null } };
    return non(409, 'Ce rabais n’est plus disponible (réponse du serveur).');
  }
  if (!dejaPrise) {
    comptes[jeton] = {
      ...a,
      prochain_paiement: { date: a.offre_50!.date!, montant_cents: a.offre_50!.montant_cents! },
      offre_50: { disponible: false, date: null, montant_cents: null },
    };
    if (jeton === 'leo-perdue') return 'panne';
  }
  return ok({ ok: true });
}

// ── La fausse fenêtre ──

const session = (id: string): Faux => ok({
  statut: id.includes('ouverte') ? 'ouverte' : id.includes('a_verifier') ? 'a_verifier' : 'complete',
  ...(id.includes('a_verifier') ? { paiement: 'recu' } : {}),
  type: 'leo', palier: null, duree: null, date_premier_paiement: null,
});

function ouvrirFausseFenetre(jeton: string) {
  const fond = document.createElement('div');
  fond.id = 'helcimPayIframe';
  fond.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px';
  const dire = (eventStatus: string, eventMessage?: unknown) =>
    window.dispatchEvent(new MessageEvent('message', { origin: 'https://secure.helcim.app', data: { eventName: `helcim-pay-js-${jeton}`, eventStatus, eventMessage } }));
  const bouton = (texte: string, geste: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `Simulation : ${texte}`;
    b.style.cssText = 'background:#fff;color:#1a1a1a;padding:14px 24px;border-radius:12px;font-weight:700';
    b.onclick = geste;
    fond.appendChild(b);
  };
  bouton('payer', () => dire('SUCCESS', { data: {}, hash: 'paye' }));
  bouton('payer, sans confirmation', () => dire('SUCCESS', { data: {}, hash: 'perdu' }));
  bouton('carte refusée, puis fermer', () => { dire('ABORTED'); dire('HIDE'); });
  bouton('fermer', () => dire('HIDE'));
  document.body.appendChild(fond);
}

function installer() {
  const vrai = window.fetch.bind(window);
  window.appendHelcimPayIframe = ouvrirFausseFenetre;
  window.fetch = async (entree, init) => {
    const url = new URL(entree instanceof Request ? entree.url : String(entree), window.location.href);
    const chemin = url.pathname.split('/functions/v1/')[1];
    const corps = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
    const repondre: Record<string, () => Faux | Promise<Faux>> = {
      'leo-offre': leoOffre,
      'leo-checkout': () => leoCheckout(corps),
      'abonnement-carte': () => abonnementCarte(corps),
      'paiement-confirmer': () => (corps.reponse?.hash === 'perdu' ? 'panne' : ok({ ok: true, session_id: 'mock_leo_complete', debite: 'rien' })),
      'paiement-abandonner': () => ok({ paye: false }),
      'continuite-session': () => session(url.searchParams.get('session_id') ?? ''),
    };
    if (!chemin || !Object.hasOwn(repondre, chemin)) return vrai(entree, init);
    await attendre(600);
    const r = await repondre[chemin]();
    if (r === 'panne') throw new TypeError('Panne simulée');
    return new Response(JSON.stringify(r.corps), { status: r.statut });
  };
}

if (process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_LEO_MOCK === '1' && typeof window !== 'undefined') {
  installer();
}
