/**
 * Cueillette en clinique — option « Récupérer ma commande en clinique » du paiement.
 *
 * Le client choisit de passer prendre sa commande : aucuns frais de livraison. La
 * commande WooCommerce reçoit un mode d'expédition « Cueillette en clinique »
 * (visible dans l'admin, le bon de préparation et les courriels) + la meta
 * PICKUP_META_KEY, lue par le snippet WordPress des courriels
 * (wordpress/snippets/neo-pickup-emails.php).
 *
 * Délai annoncé : « d'ici 30 minutes » seulement pendant les heures d'ouverture
 * (et au moins 30 min avant la fermeture) ; sinon, « dès l'ouverture » avec le
 * prochain jour d'ouverture. Les fins de semaine et les fériés du Québec sont fermés.
 * Mêmes heures que supabase/functions/_shared/boutique/ouverture.js dans NEO Hub (les
 * courriels de commande) : garder les deux synchronisés. Le snippet PHP de WordPress,
 * remplacé par ces courriels, ne connaît pas les fériés.
 */

export const PICKUP_META_KEY = '_neo_pickup';
export const PICKUP_SHIPPING_TITLE = 'Cueillette en clinique';
export const CLINIC_ADDRESS = '7005 Bd Taschereau #350, Brossard, QC J4Z 1A7';
export const CLINIC_HOURS_LABEL = 'Lundi au jeudi de 8 h à 17 h · Vendredi de 8 h à 12 h';

/** Heures d'ouverture par jour de la semaine (0 = dimanche), en minutes depuis minuit. */
const OPENING: Record<number, { open: number; close: number }> = {
  1: { open: 8 * 60, close: 17 * 60 },
  2: { open: 8 * 60, close: 17 * 60 },
  3: { open: 8 * 60, close: 17 * 60 },
  4: { open: 8 * 60, close: 17 * 60 },
  5: { open: 8 * 60, close: 12 * 60 },
};
const READY_DELAY_MIN = 30;
const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

const DAY_MS = 86_400_000;
const utc = (year: number, month: number, day: number) => Date.UTC(year, month - 1, day);
const weekday = (day: number) => new Date(day).getUTCDay();
const mondayFrom = (day: number) => day + ((8 - weekday(day)) % 7) * DAY_MS;
const sundayToMonday = (day: number) => (weekday(day) === 0 ? day + DAY_MS : day);

/** Vendredi saint : deux jours avant Pâques (calcul grégorien de Meeus). */
function goodFriday(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return utc(year, Math.floor(n / 31), (n % 31) + 1) - 2 * DAY_MS;
}

function isHoliday(day: number): boolean {
  const y = new Date(day).getUTCFullYear();
  return [
    utc(y, 1, 1),
    goodFriday(y),
    mondayFrom(utc(y, 5, 18)), // Patriotes : le lundi qui précède le 25 mai
    sundayToMonday(utc(y, 6, 24)),
    sundayToMonday(utc(y, 7, 1)),
    mondayFrom(utc(y, 9, 1)), // fête du Travail
    mondayFrom(utc(y, 10, 8)), // Action de grâces : 2e lundi d'octobre
    utc(y, 12, 25),
  ].includes(day);
}

/** Heures d'ouverture d'un jour (minuit UTC), ou rien s'il est fermé. */
const openingOf = (day: number) => (isHoliday(day) ? undefined : OPENING[weekday(day)]);

/** Le jour (compté à minuit UTC) et les minutes depuis minuit, à l'heure de Montréal. */
function clinicClock(date: Date): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { day: utc(get('year'), get('month'), get('day')), minutes: get('hour') * 60 + get('minute') };
}

function formatHour(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** Message de disponibilité affiché au client, selon l'heure de la commande. */
export function pickupReadyMessage(date: Date = new Date()): string {
  const { day, minutes } = clinicClock(date);
  const today = openingOf(day);
  if (today && minutes >= today.open && minutes <= today.close - READY_DELAY_MIN) {
    return 'Ta commande a bien été reçue. Elle sera disponible d’ici 30 minutes.';
  }
  if (today && minutes < today.open) {
    return `Ta commande a bien été reçue. Elle sera prête dès l’ouverture de la clinique, aujourd’hui à ${formatHour(today.open)}.`;
  }
  for (let i = 1; i <= 7; i++) {
    const d = day + i * DAY_MS;
    const next = openingOf(d);
    if (next) {
      const when = i === 1 ? 'demain' : DAY_NAMES[weekday(d)];
      return `Ta commande a bien été reçue. Elle sera prête dès l’ouverture de la clinique, ${when} à ${formatHour(next.open)}.`;
    }
  }
  return 'Ta commande a bien été reçue.';
}
