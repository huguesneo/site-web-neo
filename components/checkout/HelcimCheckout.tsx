'use client';

/**
 * Paiement HelcimPay.js : ouvre la fenêtre Helcim par-dessus le Checkout (le
 * client reste sur neoperformance.ca), écoute ses événements et fait confirmer
 * le paiement par notre serveur. Aucune donnée de carte ne passe par le site.
 */

const HELCIM_SCRIPT = 'https://secure.helcim.app/helcim-pay/services/start.js';
const DECLINED = 'Paiement refusé : vérifie ta carte ou essaie une autre carte.';
const CANCELLED = 'Paiement annulé. Tu peux réessayer quand tu veux.';

declare global {
  interface Window { appendHelcimPayIframe?: (checkoutToken: string, allowExit?: boolean) => void }
}

let scriptPromise: Promise<void> | null = null;
function loadHelcimScript(): Promise<void> {
  if (typeof window !== 'undefined' && window.appendHelcimPayIframe) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = HELCIM_SCRIPT;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { scriptPromise = null; reject(new Error('Le module de paiement Helcim n’a pas pu se charger. Vérifie ta connexion, puis réessaie.')); };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

function removeHelcimIframe() {
  document.getElementById('helcimPayIframe')?.remove();
}

/** Extrait { data, hash } du message SUCCESS (chaîne JSON ou objet selon la version). */
function rawResponseFrom(eventMessage: unknown): { data: unknown; hash: string } | null {
  let msg: unknown = eventMessage;
  if (typeof msg === 'string') { try { msg = JSON.parse(msg); } catch { return null; } }
  const m = msg as { data?: { data?: unknown; hash?: string }; hash?: string } | null;
  if (m?.data && typeof m.data.hash === 'string') return { data: m.data.data, hash: m.data.hash };
  if (m && typeof m.hash === 'string') return { data: m.data, hash: m.hash };
  return null;
}

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; json: Record<string, unknown> }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json };
}

export async function payWithHelcim(args: {
  orderId: string | number;
  /** Appelé dès que Helcim a approuvé, avant la confirmation serveur (quelques secondes). */
  onConfirming?: () => void;
}): Promise<{ approved: true } | { approved: false; error: string }> {
  const { orderId, onConfirming } = args;
  try {
    await loadHelcimScript();
  } catch (e) {
    return { approved: false, error: e instanceof Error ? e.message : 'Le paiement n’a pas pu être lancé.' };
  }

  const init = await postJson('/api/hcm/initialize', { orderId }).catch(() => null);
  const checkoutToken = init?.json?.checkoutToken;
  if (!init?.ok || typeof checkoutToken !== 'string') {
    return { approved: false, error: String(init?.json?.error || 'Le paiement n’a pas pu être lancé. Aucun montant n’a été prélevé : réessaie dans un instant.') };
  }
  if (!window.appendHelcimPayIframe) return { approved: false, error: 'Le module de paiement Helcim n’a pas pu se charger. Réessaie.' };

  return new Promise((resolve) => {
    const key = 'helcim-pay-js-' + checkoutToken;
    let declined = false;
    let done = false;

    async function onMessage(event: MessageEvent) {
      const d = event.data as { eventName?: string; eventStatus?: string; eventMessage?: unknown } | null;
      if (!d || d.eventName !== key || done) return;

      if (d.eventStatus === 'ABORTED') { declined = true; return; } // le client peut réessayer dans la fenêtre

      if (d.eventStatus === 'SUCCESS') {
        const raw = rawResponseFrom(d.eventMessage);
        done = true; // ignore tout HIDE qui suivrait
        window.removeEventListener('message', onMessage);
        removeHelcimIframe();
        if (!raw) {
          resolve({ approved: false, error: 'Ton paiement a été reçu mais n’a pas pu être confirmé. Ne repaie pas : écris-nous à info@neoperformance.ca.' });
          return;
        }
        onConfirming?.();
        const conf = await postJson('/api/hcm/confirm', { orderId, rawDataResponse: raw }).catch(() => null);
        if (conf?.ok && conf.json.approved === true) resolve({ approved: true });
        else resolve({ approved: false, error: String(conf?.json?.error || 'Ton paiement a été reçu mais n’a pas pu être confirmé. Ne repaie pas : écris-nous à info@neoperformance.ca.') });
        return;
      }

      if (d.eventStatus === 'HIDE') {
        done = true; // ignore tout événement suivant
        window.removeEventListener('message', onMessage);
        removeHelcimIframe();
        const ab = await postJson('/api/hcm/abandon', { orderId, checkoutToken }).catch(() => null);
        // Le webhook a déjà appliqué le paiement : c'est un succès, ne pas inviter à repayer.
        if (ab?.json?.paid === true) resolve({ approved: true });
        else resolve({ approved: false, error: declined ? DECLINED : CANCELLED });
      }
    }

    window.addEventListener('message', onMessage);
    window.appendHelcimPayIframe!(checkoutToken, true);
  });
}
