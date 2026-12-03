import * as mock from './mock';

/*
  Appels aux fonctions publiques de NEO KPI pour la page /rdv/[code]
  (confirmation d'une rencontre découverte). Toute la logique vit dans NEO KPI
  (supabase/functions/rdv-public, rdv-confirmer, rdv-deplacer) : ce module ne
  fait que relayer et traduire les réponses en états de page.

  Fonctions déployées sans vérification JWT : aucun en-tête d'authentification.
  CORS limité à neoperformance.ca (et localhost:3000 tant que cors_localhost
  est activé dans rdv_confirmation_config).

  Simulation locale : voir mock.ts (NEXT_PUBLIC_RDV_MOCK=1). Jamais sur Netlify.
*/

export type StatutRdv = 'en_attente' | 'confirme' | 'deplace' | 'passe' | 'annule' | 'annule_auto' | 'inconnu';

export interface RdvPublic {
  statut: StatutRdv;
  prenom: string | null;
  date: string | null; // ISO
  closer_prenom: string | null;
  lien_deplacement: string | null;
}

// Rencontre qui ne se confirme plus ni ne se déplace (passée, annulée, code inconnu).
export class RdvInactif extends Error {}
// Réseau, serveur, trop de requêtes ou écritures fermées : la page propose d'appeler la clinique.
export class ErreurRdv extends Error {}

const STATUTS_ACTIFS: StatutRdv[] = ['en_attente', 'confirme', 'deplace'];

export const modeSimule = process.env.NEXT_PUBLIC_RDV_MOCK === '1';
const BASE_URL = (
  process.env.NEXT_PUBLIC_RDV_API_URL || 'https://cbqwrmyctsfdqmenczhm.supabase.co/functions/v1/'
).replace(/\/?$/, '/');

// Même format que NEO KPI (codeValide) : inutile d'appeler le serveur sinon.
export function codeValide(code: string): boolean {
  return /^[0-9A-Za-z]{8}$/.test(code);
}

async function appel(chemin: string, corps?: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  let reponse: Response;
  try {
    reponse = await fetch(
      BASE_URL + chemin,
      corps === undefined
        ? { cache: 'no-store' }
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(corps),
            cache: 'no-store',
          },
    );
  } catch {
    throw new ErreurRdv('reseau');
  }
  let data: Record<string, unknown> = {};
  try {
    data = (await reponse.json()) ?? {};
  } catch {
    // corps vide ou non JSON
  }
  return { status: reponse.status, data };
}

// 404 (code inconnu) et 409 (rencontre plus active) : la page affiche « plus active ».
function verifier({ status }: { status: number }) {
  if (status === 404 || status === 409) throw new RdvInactif();
  if (status < 200 || status >= 300) throw new ErreurRdv(String(status));
}

// Lecture seule : ouvrir la page ne confirme jamais rien.
export async function lireRdv(code: string): Promise<RdvPublic> {
  if (!codeValide(code)) throw new RdvInactif();
  if (modeSimule) return mock.lireRdv(code);
  const r = await appel(`rdv-public?code=${encodeURIComponent(code)}`);
  verifier(r);
  const d = r.data as Partial<RdvPublic>;
  const statut = (d.statut ?? 'inconnu') as StatutRdv;
  if (!STATUTS_ACTIFS.includes(statut)) throw new RdvInactif();
  return {
    statut,
    prenom: d.prenom ?? null,
    date: d.date ?? null,
    closer_prenom: d.closer_prenom ?? null,
    lien_deplacement: d.lien_deplacement ?? null,
  };
}

// Appelé seulement au clic sur le bouton. Idempotent côté NEO KPI.
export async function confirmerRdv(code: string): Promise<void> {
  if (modeSimule) return mock.confirmerRdv(code);
  const r = await appel('rdv-confirmer', { code });
  verifier(r);
  if (r.data.statut !== 'confirme') throw new ErreurRdv('reponse');
}

// Renvoie le lien de déplacement GHL vers lequel la page redirige.
export async function deplacerRdv(code: string): Promise<string> {
  if (modeSimule) return mock.deplacerRdv(code);
  const r = await appel('rdv-deplacer', { code });
  verifier(r);
  const lien = r.data.lien_deplacement;
  if (typeof lien !== 'string' || !/^https:\/\//.test(lien)) throw new ErreurRdv('lien');
  return lien;
}

// « jeudi 5 décembre » et « 14 h » ou « 14 h 30 », heure de Montréal.
export function dateRdv(iso: string | null): { jour: string; heure: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('fr-CA', {
      timeZone: 'America/Toronto',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  const heure = `${Number(p.hour)} h${p.minute === '00' ? '' : ` ${p.minute}`}`;
  return { jour: `${p.weekday} ${p.day} ${p.month}`, heure };
}
