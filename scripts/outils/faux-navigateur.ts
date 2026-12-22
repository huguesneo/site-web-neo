/*
 * Faux navigateur pour les tests de la fenêtre HelcimPay.js : `window`,
 * `document` et `fetch` réduits à ce que le code utilise. Aucun appel réseau.
 */
export const ORIGINE_HELCIM = 'https://secure.helcim.app';
export const SCRIPT_HELCIM = 'https://secure.helcim.app/helcim-pay/services/start.js';

type Ecouteur = (e: { origin: string; data: unknown }) => unknown;

export function installerFauxNavigateur() {
  const ecouteurs = new Set<Ecouteur>();
  const etat = {
    /** Ce que fait la balise script : charge le module, échoue, ou charge sans rien exposer. */
    script: 'charge' as 'charge' | 'echec' | 'vide',
    scriptsAjoutes: [] as string[],
    ouvertures: [] as unknown[][],
    iframe: false,
  };
  const w: any = {
    addEventListener: (type: string, f: Ecouteur) => { if (type === 'message') ecouteurs.add(f); },
    removeEventListener: (type: string, f: Ecouteur) => { if (type === 'message') ecouteurs.delete(f); },
  };
  const appendHelcimPayIframe = (...args: unknown[]) => { etat.ouvertures.push(args); etat.iframe = true; };
  (globalThis as any).window = w;
  (globalThis as any).document = {
    createElement: () => ({}),
    getElementById: (id: string) => (id === 'helcimPayIframe' && etat.iframe ? { remove: () => { etat.iframe = false; } } : null),
    head: {
      appendChild: (s: { src: string; onload?: () => void; onerror?: () => void }) => {
        etat.scriptsAjoutes.push(s.src);
        queueMicrotask(() => {
          if (etat.script === 'echec') { s.onerror?.(); return; }
          if (etat.script === 'charge') w.appendHelcimPayIframe = appendHelcimPayIframe;
          s.onload?.();
        });
      },
    },
  };
  return {
    etat,
    ecouteurs: () => ecouteurs.size,
    /** Le module est déjà chargé. */
    chargerModule: () => { w.appendHelcimPayIframe = appendHelcimPayIframe; },
    /** Un message reçu par la page. */
    envoyer: (jeton: string, eventStatus: string, eventMessage?: unknown, origin = ORIGINE_HELCIM) => {
      for (const f of [...ecouteurs]) f({ origin, data: { eventName: `helcim-pay-js-${jeton}`, eventStatus, eventMessage } });
    },
  };
}

/** Laisse passer les promesses en attente. */
export const souffler = () => new Promise<void>((r) => setTimeout(r, 0));

export function compteur() {
  let echecs = 0;
  process.exitCode = 1; // un test arrêté avant `finir` (promesse jamais tenue) est un échec
  return {
    check(nom: string, ok: boolean, detail?: unknown) {
      if (ok) console.log(`  ✓ ${nom}`);
      else { echecs++; console.error(`  ✗ ${nom}`, detail !== undefined ? JSON.stringify(detail) : ''); }
    },
    finir() {
      if (echecs) { console.error(`\n${echecs} échec(s)`); process.exit(1); }
      process.exitCode = 0;
      console.log('\nTout est vert.');
    },
  };
}
