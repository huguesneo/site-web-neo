import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import {
  CHAMP_PIEGE,
  MAX_CV_OCTETS,
  chiffresTelephone,
  extensionCv,
  postesOuverts,
  lienVideoValide,
  validerCandidature,
  type ExtensionCv,
} from '@/lib/carrieres';
import type { Poste } from '@/data/postes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Réception d'une candidature (formulaire de /carrieres/[slug]).
 *
 * Envoie la candidature par courriel avec Resend, CV en pièce jointe.
 * Le CV ne fait que transiter en mémoire : rien n'est écrit sur disque, en
 * base ou dans les journaux. On ne journalise aucun renseignement personnel,
 * seulement des erreurs techniques.
 *
 * Variables d'environnement (serveur seulement) :
 * - RESEND_API_KEY
 * - CARRIERES_DESTINATAIRES : adresses séparées par des virgules
 * - CARRIERES_DESTINATAIRES_VENTES : idem, pour les postes marqués
 *   `listeDestinataires: 'ventes'` dans data/postes.ts
 */

const EXPEDITEUR = 'NEO Performance Carrières <carrieres@neoperformance.ca>';

/** Variable d'environnement de chaque liste de destinataires particulière. */
const VARIABLES_LISTES: Record<NonNullable<Poste['listeDestinataires']>, string> = {
  ventes: 'CARRIERES_DESTINATAIRES_VENTES',
};

function listeAdresses(valeur: string | undefined): string[] {
  return (valeur ?? '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);
}
const FUSEAU = 'America/Toronto';

/** Marge au-dessus des 4 Mo du CV pour les champs texte et l'enveloppe multipart. */
const MAX_CORPS_OCTETS = MAX_CV_OCTETS + 256 * 1024;

const MESSAGE_ECHEC =
  'Votre candidature n\'a pas pu être envoyée. Veuillez réessayer dans quelques minutes. Si le problème persiste, écrivez-nous à info@neoperformance.ca.';

/* ─────────────────────────── Limite par adresse IP ─────────────────────────── */

/*
  Limite simple, en mémoire : 5 envois par heure et par IP. Elle bloque les
  envois en rafale, mais repart à zéro quand Netlify recycle la fonction.
*/
const LIMITE_ENVOIS = 5;
const FENETRE_MS = 60 * 60 * 1000;
const envoisParIp = new Map<string, number[]>();

function limiteAtteinte(ip: string): boolean {
  const maintenant = Date.now();
  const recents = (envoisParIp.get(ip) ?? []).filter((t) => maintenant - t < FENETRE_MS);
  if (recents.length >= LIMITE_ENVOIS) {
    envoisParIp.set(ip, recents);
    return true;
  }
  recents.push(maintenant);
  envoisParIp.set(ip, recents);

  // Ménage occasionnel pour que la table ne grossisse pas indéfiniment.
  if (envoisParIp.size > 5000) {
    for (const [cle, temps] of envoisParIp) {
      if (temps.every((t) => maintenant - t >= FENETRE_MS)) envoisParIp.delete(cle);
    }
  }
  return false;
}

/** Netlify fournit l'IP du visiteur ; sinon, première valeur de x-forwarded-for. */
function adresseIp(req: NextRequest): string {
  const netlify = req.headers.get('x-nf-client-connection-ip');
  if (netlify) return netlify.trim();
  const chaine = req.headers.get('x-forwarded-for');
  if (chaine) return chaine.split(',')[0].trim();
  return req.headers.get('x-real-ip') ?? 'inconnue';
}

/* ──────────────────────────────── Nettoyage ──────────────────────────────── */

/** Texte sur une ligne : aucun caractère de contrôle (donc aucun saut de ligne), espaces réduits. */
function uneLigne(valeur: string): string {
  return valeur
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Texte sur plusieurs lignes : on garde les sauts de ligne, on retire les autres caractères de contrôle. */
function plusieursLignes(valeur: string): string {
  return valeur
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function echapperHtml(valeur: string): string {
  return valeur
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Caractères interdits dans un nom de fichier joint. */
function nomFichierSur(valeur: string): string {
  return uneLigne(valeur).replace(/[\\/:*?"<>|]/g, '').slice(0, 120).trim();
}

function champTexte(donnees: FormData, cle: string): string {
  const valeur = donnees.get(cle);
  return typeof valeur === 'string' ? valeur : '';
}

/* ───────────────────────── Signature réelle du fichier ───────────────────────── */

const SIGNATURES: Record<ExtensionCv, number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  doc: [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], // Word 97-2003 (OLE)
  docx: [0x50, 0x4b, 0x03, 0x04], // archive ZIP (Office Open XML)
};

function signatureValide(octets: Buffer, ext: ExtensionCv): boolean {
  const attendu = SIGNATURES[ext];
  return octets.length >= attendu.length && attendu.every((o, i) => octets[i] === o);
}

/* ─────────────────────────────────── Courriel ─────────────────────────────────── */

function formaterTelephone(chiffres: string): string {
  return `${chiffres.slice(0, 3)}-${chiffres.slice(3, 6)}-${chiffres.slice(6)}`;
}

function corpsHtml(c: {
  poste: string;
  nomComplet: string;
  telephone: string;
  telephoneChiffres: string;
  courriel: string;
  situation: string;
  /** Lien déjà validé (http/https), ou null. */
  video: string | null;
  recuLe: string;
}): string {
  const e = echapperHtml;
  const ligne = (libelle: string, valeur: string) => `
        <tr>
          <th align="left" valign="top" style="padding:12px 16px;border-bottom:1px solid #E5E7EB;width:180px;font-weight:600;color:#374151;">${libelle}</th>
          <td valign="top" style="padding:12px 16px;border-bottom:1px solid #E5E7EB;color:#111827;">${valeur}</td>
        </tr>`;

  return `<!DOCTYPE html>
<html lang="fr">
  <body style="margin:0;padding:24px;background:#F9FAFB;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111827;">
    <div style="max-width:640px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;overflow:hidden;">
      <div style="padding:20px 16px;border-bottom:3px solid #00BBB1;">
        <strong style="font-size:18px;">Nouvelle candidature</strong>
      </div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${ligne('Poste', e(c.poste))}${ligne('Nom', e(c.nomComplet))}${ligne(
        'Téléphone',
        `<a href="tel:+1${c.telephoneChiffres}" style="color:#007F78;">${e(c.telephone)}</a>`,
      )}${ligne('Courriel', `<a href="mailto:${e(c.courriel)}" style="color:#007F78;">${e(c.courriel)}</a>`)}${ligne(
        'Une situation où la personne a réglé un problème par elle-même',
        `<div style="white-space:pre-wrap;">${e(c.situation)}</div>`,
      )}${ligne(
        'Vidéo de présentation',
        c.video
          ? `<a href="${e(c.video)}" style="color:#007F78;word-break:break-all;">${e(c.video)}</a>`
          : '<span style="color:#6B7280;">Aucune</span>',
      )}${ligne('Reçue le', e(c.recuLe))}
      </table>
      <p style="margin:0;padding:16px;font-size:13px;color:#6B7280;">Le CV est en pièce jointe. Répondre à ce courriel écrit directement à la personne candidate.</p>
    </div>
  </body>
</html>`;
}

/* ──────────────────────────────────── Route ──────────────────────────────────── */

function refus(status: number, corps: Record<string, unknown>) {
  return NextResponse.json({ ok: false, ...corps }, { status });
}

export async function POST(req: NextRequest) {
  const longueur = Number(req.headers.get('content-length') ?? 0);
  if (longueur > MAX_CORPS_OCTETS) {
    return refus(413, { erreurs: { cv: 'Votre CV ne doit pas dépasser 4 Mo.' }, message: 'Votre CV ne doit pas dépasser 4 Mo.' });
  }

  let donnees: FormData;
  try {
    donnees = await req.formData();
  } catch {
    return refus(400, { message: MESSAGE_ECHEC });
  }

  // Champ piège rempli : un robot. On répond comme si tout allait bien, sans rien envoyer.
  if (champTexte(donnees, CHAMP_PIEGE).trim() !== '') {
    return NextResponse.json({ ok: true });
  }

  const valeurs = {
    prenom: uneLigne(champTexte(donnees, 'prenom')),
    nom: uneLigne(champTexte(donnees, 'nom')),
    telephone: uneLigne(champTexte(donnees, 'telephone')),
    courriel: uneLigne(champTexte(donnees, 'courriel')).toLowerCase(),
    poste: uneLigne(champTexte(donnees, 'poste')),
    situation: plusieursLignes(champTexte(donnees, 'situation')),
    video: uneLigne(champTexte(donnees, 'video')),
    consentement: champTexte(donnees, 'consentement') === 'oui',
  };
  const fichier = donnees.get('cv');
  const cv = fichier instanceof File ? fichier : null;

  const ouverts = postesOuverts();
  const erreurs = validerCandidature(
    valeurs,
    cv ? { nom: cv.name, taille: cv.size, type: cv.type } : null,
    ouverts.map((p) => p.slug),
  );

  let contenuCv: Buffer | null = null;
  const ext = cv ? extensionCv(cv.name) : null;
  if (!erreurs.cv && cv && ext) {
    contenuCv = Buffer.from(await cv.arrayBuffer());
    if (contenuCv.length > MAX_CV_OCTETS) erreurs.cv = 'Votre CV ne doit pas dépasser 4 Mo.';
    else if (!signatureValide(contenuCv, ext)) erreurs.cv = 'Votre CV doit être un fichier PDF, DOC ou DOCX.';
  }

  if (Object.keys(erreurs).length > 0 || !contenuCv || !ext) {
    return refus(400, { erreurs, message: 'Veuillez corriger les champs indiqués.' });
  }

  // Comptée après la validation : une erreur de saisie ne coûte pas d'essai au candidat.
  if (limiteAtteinte(adresseIp(req))) {
    return refus(429, {
      message: 'Vous avez envoyé plusieurs candidatures en peu de temps. Veuillez réessayer dans une heure.',
    });
  }

  const poste = ouverts.find((p) => p.slug === valeurs.poste)!;

  const cle = process.env.RESEND_API_KEY;
  let destinataires = listeAdresses(process.env.CARRIERES_DESTINATAIRES);
  if (poste.listeDestinataires) {
    const variable = VARIABLES_LISTES[poste.listeDestinataires];
    const liste = listeAdresses(process.env[variable]);
    // Variable absente : on se rabat sur la liste générale pour ne perdre aucune candidature.
    if (liste.length > 0) destinataires = liste;
    else console.error(`[carrieres] ${variable} manquante, envoi à CARRIERES_DESTINATAIRES`);
  }
  if (!cle || destinataires.length === 0) {
    console.error('[carrieres] RESEND_API_KEY ou CARRIERES_DESTINATAIRES manquante');
    return refus(503, { message: MESSAGE_ECHEC });
  }

  const telephoneChiffres = chiffresTelephone(valeurs.telephone)!;
  const telephone = formaterTelephone(telephoneChiffres);
  const nomComplet = `${valeurs.prenom} ${valeurs.nom}`;
  const recuLe = new Intl.DateTimeFormat('fr-CA', {
    timeZone: FUSEAU,
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date());

  // Toutes les valeurs de l'objet sont déjà sur une ligne (uneLigne) : aucune injection d'en-tête possible.
  const objet = uneLigne(
    `Candidature · ${poste.titre} · ${nomComplet} · ${telephone} · ${valeurs.courriel}`,
  );

  try {
    const resend = new Resend(cle);
    const { error } = await resend.emails.send({
      from: EXPEDITEUR,
      to: destinataires,
      replyTo: valeurs.courriel,
      subject: objet,
      html: corpsHtml({
        poste: poste.titre,
        nomComplet,
        telephone,
        telephoneChiffres,
        courriel: valeurs.courriel,
        situation: valeurs.situation,
        video: lienVideoValide(valeurs.video),
        recuLe,
      }),
      attachments: [
        {
          filename: `${nomFichierSur(`CV - ${nomComplet}`) || 'CV'}.${ext}`,
          content: contenuCv,
        },
      ],
    });
    if (error) {
      // Nom de l'erreur seulement : le message pourrait citer une adresse.
      console.error(`[carrieres] échec Resend : ${error.name}`);
      return refus(502, { message: MESSAGE_ECHEC });
    }
  } catch (e) {
    console.error(`[carrieres] exception à l'envoi : ${e instanceof Error ? e.name : 'inconnue'}`);
    return refus(502, { message: MESSAGE_ECHEC });
  }

  return NextResponse.json({ ok: true });
}
