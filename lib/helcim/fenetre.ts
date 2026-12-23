/*
  La fenêtre HelcimPay.js (navigateur) : la charger, l'ouvrir, écouter ses
  messages et rendre UNE issue. Aucune donnée de carte ne passe par le site, et
  aucun appel au serveur ici : l'appelant fournit `confirmer` et `abandonner`.
  Utilisée par la boutique (components/checkout/HelcimCheckout.tsx), NEO
  Continuité et la page « nouvelle carte ».

  La fenêtre envoie { eventName: 'helcim-pay-js-<checkoutToken>', eventStatus, eventMessage } :
    SUCCESS  approuvé, `eventMessage` porte { data, hash }
    ABORTED  refus ; la cliente peut réessayer dans la même fenêtre
    HIDE     fenêtre fermée
*/

const SCRIPT_HELCIM = 'https://secure.helcim.app/helcim-pay/services/start.js';
const ORIGINE_HELCIM = 'https://secure.helcim.app';

export const PAS_CONFIRME = 'Ton paiement a été reçu mais n’a pas pu être confirmé. Ne repaie pas : écris-nous à info@neoperformance.ca.';
const PAS_VERIFIE = 'On n’arrive pas à vérifier si un paiement est passé. Ne repaie pas : écris-nous à info@neoperformance.ca.';
const PAS_OUVERTE = 'La fenêtre sécurisée n’a pas pu s’ouvrir. Rien n’a été débité : vérifie ta connexion, puis réessaie.';
export const REFUSE = 'Paiement refusé : vérifie ta carte ou essaie une autre carte.';
export const ANNULE = 'Paiement annulé. Tu peux réessayer quand tu veux.';

declare global {
  interface Window { appendHelcimPayIframe?: (checkoutToken: string, allowExit?: boolean) => void }
}

export type ReponseFenetre = { data: unknown; hash: string };

/**
 * `annule` et `refuse` : rien n'a été débité, un nouvel essai est permis.
 * `erreur` : le paiement est peut-être passé, NE JAMAIS proposer de repayer.
 */
export type ResultatFenetre = { etat: 'approuve' } | { etat: 'annule' | 'refuse' | 'erreur'; message: string };

let chargement: Promise<void> | null = null;
/** Charge le module une seule fois. Rejette s'il est injoignable ; un nouvel appel réessaie. */
export function chargerHelcim(): Promise<void> {
  if (typeof window !== 'undefined' && window.appendHelcimPayIframe) return Promise.resolve();
  if (!chargement) {
    chargement = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_HELCIM;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { chargement = null; reject(new Error('module de paiement injoignable')); };
      document.head.appendChild(s);
    });
  }
  return chargement;
}

function retirerFenetre() {
  document.getElementById('helcimPayIframe')?.remove();
}

/** Extrait { data, hash } du message SUCCESS (chaîne JSON ou objet selon la version). */
function lireReponse(eventMessage: unknown): ReponseFenetre | null {
  let msg: unknown = eventMessage;
  if (typeof msg === 'string') { try { msg = JSON.parse(msg); } catch { return null; } }
  const m = msg as { data?: { data?: unknown; hash?: string }; hash?: string } | null;
  if (m?.data && typeof m.data.hash === 'string') return { data: m.data.data, hash: m.data.hash };
  if (m && typeof m.hash === 'string') return { data: m.data, hash: m.hash };
  return null;
}

type Options = {
  checkoutToken: string;
  /** Fait confirmer la réponse par le serveur. `refuse` : rien n'a été débité, un nouvel essai est permis. */
  confirmer: (r: ReponseFenetre) => Promise<{ ok: boolean; refuse?: boolean; message?: string }>;
  /** La fenêtre a été fermée : le serveur dit si elle a été payée. `null` ou un rejet : on ne sait pas. */
  abandonner: () => Promise<{ paye: boolean | null; message?: string }>;
  /** Réponse reçue, avant la confirmation du serveur (quelques secondes). */
  onConfirmation?: () => void;
  /** Fenêtre fermée, avant la réponse de `abandonner`. */
  onFermeture?: () => void;
  /**
   * Boutique seulement, comportement d'origine conservé tel quel : l'origine du
   * message n'est pas contrôlée, et une réponse arrivée après la fermeture est
   * ignorée. Ne pas utiliser ailleurs.
   */
  commeBoutique?: boolean;
  /** Quel achat : le même texte que pour `verifierFenetre`. */
  pour?: string;
};

async function modulePret(): Promise<boolean> {
  try {
    await chargerHelcim();
  } catch {
    return false;
  }
  if (window.appendHelcimPayIframe) return true;
  chargement = null; // chargé sans effet : le prochain essai recharge le module
  return false;
}

/** Les achats que le serveur a confiés à Helcim, et pour lesquels le module a manqué. */
const enPanne = new Set<string>();
/**
 * À appeler avant de demander une vente. La page ne connaît pas encore le
 * processeur : rien n'est chargé, sauf si le module vient de manquer à la
 * fenêtre de CET achat (`pour`). Un autre passe peut-être par Stripe : il n'est
 * ni bloqué, ni ralenti par un script de Helcim. Sans ça, chaque clic laisserait une session ouverte chez le serveur,
 * qui en refuse plus de 5 par courriel en 24 h, abandonnées comprises.
 * Rend le message à afficher, ou `null` : continuer.
 */
export async function verifierFenetre(pour = ''): Promise<string | null> {
  if (!enPanne.has(pour)) return null;
  if (!(await modulePret())) return PAS_OUVERTE;
  enPanne.clear(); // le module est là, pour tous
  return null;
}

export async function ouvrirFenetreHelcim(o: Options): Promise<ResultatFenetre> {
  if (!(await modulePret())) {
    enPanne.add(o.pour ?? '');
    return { etat: 'annule', message: PAS_OUVERTE };
  }

  return new Promise((resolve) => {
    const nom = 'helcim-pay-js-' + o.checkoutToken;
    let refusee = false;
    let fermee = false;
    let repondue = false;

    function finir(r: ResultatFenetre) {
      window.removeEventListener('message', surMessage);
      resolve(r);
    }

    async function confirmer(eventMessage: unknown) {
      const reponse = lireReponse(eventMessage);
      if (!reponse) return finir({ etat: 'erreur', message: PAS_CONFIRME });
      o.onConfirmation?.();
      const c = await o.confirmer(reponse).catch(() => null);
      if (c?.ok) finir({ etat: 'approuve' });
      else finir({ etat: c?.refuse ? 'refuse' : 'erreur', message: c?.message || PAS_CONFIRME });
    }

    async function fermer() {
      o.onFermeture?.();
      const a = await o.abandonner().catch(() => null);
      if (repondue) return; // la réponse est arrivée entre-temps : c'est elle qui décide
      if (a?.paye === true) finir({ etat: 'approuve' });
      else if (a?.paye === false) finir(refusee ? { etat: 'refuse', message: REFUSE } : { etat: 'annule', message: ANNULE });
      else finir({ etat: 'erreur', message: a?.message || PAS_VERIFIE });
    }

    function surMessage(e: MessageEvent) {
      if (!o.commeBoutique && e.origin !== ORIGINE_HELCIM) return;
      const d = e.data as { eventName?: string; eventStatus?: string; eventMessage?: unknown } | null;
      if (!d || d.eventName !== nom || repondue) return;

      if (d.eventStatus === 'SUCCESS' && !(fermee && o.commeBoutique)) {
        repondue = true; // ignore tout ce qui suivrait
        retirerFenetre();
        void confirmer(d.eventMessage);
      } else if (d.eventStatus === 'ABORTED' && !fermee) {
        refusee = true; // la cliente peut réessayer dans la fenêtre
      } else if (d.eventStatus === 'HIDE' && !fermee) {
        fermee = true;
        retirerFenetre();
        void fermer();
      }
    }

    window.addEventListener('message', surMessage);
    window.appendHelcimPayIframe!(o.checkoutToken, true);
  });
}
