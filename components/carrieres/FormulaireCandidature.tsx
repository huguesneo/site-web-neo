'use client';
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CircleHelp, Loader2, Send, X } from 'lucide-react';
import {
  ACCEPT_CV,
  CHAMP_PIEGE,
  MAX_COURRIEL,
  MAX_NOM,
  MAX_SITUATION,
  MAX_LIEN_VIDEO,
  MAX_TELEPHONE,
  TEXTE_CONSENTEMENT,
  validerCandidature,
  type ChampCandidature,
  type ErreursCandidature,
  type ValeursCandidature,
} from '@/lib/carrieres';

interface Props {
  posteInitial: string;
  postes: { slug: string; titre: string }[];
}

/** Ordre d'affichage : sert à placer le focus sur la première erreur. */
const ORDRE: ChampCandidature[] = [
  'prenom',
  'nom',
  'telephone',
  'courriel',
  'poste',
  'situation',
  'cv',
  'video',
  'consentement',
];

const MESSAGE_ECHEC =
  'Votre candidature n\'a pas pu être envoyée. Veuillez réessayer dans quelques minutes. Si le problème persiste, écrivez-nous à info@neoperformance.ca.';

const classeChamp = (erreur?: string) =>
  `w-full px-4 py-3 rounded-xl border bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-neo focus:border-transparent transition ${
    erreur ? 'border-red-400' : 'border-gray-200'
  }`;

const classeLibelle = 'block text-sm font-semibold text-gray-700 mb-1.5';

function Erreur({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-sm text-red-600">
      {message}
    </p>
  );
}

/** Lien « Comment envoyer un fichier vidéo? » qui ouvre une bulle avec les étapes Google Drive. */
function AideVideo() {
  const [ouvert, setOuvert] = useState(false);
  const zoneRef = useRef<HTMLDivElement>(null);
  const boutonRef = useRef<HTMLButtonElement>(null);

  // Fermeture par Échap ou par un clic à l'extérieur de la bulle.
  useEffect(() => {
    if (!ouvert) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOuvert(false);
        boutonRef.current?.focus();
      }
    };
    const surClic = (e: MouseEvent) => {
      if (zoneRef.current && !zoneRef.current.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('keydown', surTouche);
    document.addEventListener('mousedown', surClic);
    return () => {
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('mousedown', surClic);
    };
  }, [ouvert]);

  return (
    <div ref={zoneRef} className="mt-2">
      <button
        ref={boutonRef}
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        aria-controls="candidature-video-bulle"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-neo hover:text-neo-700 underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-neo rounded"
      >
        <CircleHelp className="w-4 h-4" aria-hidden="true" />
        Comment envoyer un fichier vidéo?
      </button>

      {ouvert && (
        <div
          id="candidature-video-bulle"
          role="region"
          aria-label="Envoyer un fichier vidéo avec Google Drive"
          className="relative mt-3 rounded-2xl border border-gray-200 bg-gray-50 p-5 pr-11 shadow-lg"
        >
          {/* Pointe de la bulle */}
          <span
            aria-hidden="true"
            className="absolute -top-2 left-6 h-4 w-4 rotate-45 border-l border-t border-gray-200 bg-gray-50"
          />
          <button
            type="button"
            onClick={() => {
              setOuvert(false);
              boutonRef.current?.focus();
            }}
            aria-label="Fermer"
            className="absolute right-3 top-3 rounded-full p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-neo"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
          <p className="text-sm font-semibold text-gray-900 mb-3">
            Votre vidéo est sur votre ordinateur ou votre cellulaire? Passez par Google Drive :
          </p>
          <ol className="space-y-2.5 text-sm text-gray-600 leading-relaxed">
            {[
              <>Déposez votre vidéo dans votre Google Drive (sur drive.google.com ou dans l&apos;application Google Drive).</>,
              <>
                Cliquez sur <strong className="text-gray-800">Partager</strong>. Sous « Accès général », choisissez{' '}
                <strong className="text-gray-800">Tous les utilisateurs disposant du lien</strong>.
              </>,
              <>
                Cliquez sur <strong className="text-gray-800">Copier le lien</strong>, puis collez-le dans le champ
                ci-dessus.
              </>,
            ].map((etape, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neo text-xs font-bold text-white">
                  {i + 1}
                </span>
                <span>{etape}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export default function FormulaireCandidature({ posteInitial, postes }: Props) {
  const [valeurs, setValeurs] = useState<ValeursCandidature>({
    prenom: '',
    nom: '',
    telephone: '',
    courriel: '',
    poste: posteInitial,
    situation: '',
    video: '',
    consentement: false,
  });
  const [cv, setCv] = useState<File | null>(null);
  const [piege, setPiege] = useState('');
  const [erreurs, setErreurs] = useState<ErreursCandidature>({});
  const [tente, setTente] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);
  const [prenomRecu, setPrenomRecu] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const merciRef = useRef<HTMLDivElement>(null);
  const slugs = postes.map((p) => p.slug);

  const meta = (f: File | null) => (f ? { nom: f.name, taille: f.size, type: f.type } : null);

  // Après une première tentative, les erreurs se mettent à jour pendant la saisie.
  useEffect(() => {
    if (tente) setErreurs(validerCandidature(valeurs, meta(cv), slugs));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valeurs, cv, tente]);

  useEffect(() => {
    if (prenomRecu) merciRef.current?.focus();
  }, [prenomRecu]);

  const changer =
    (champ: keyof ValeursCandidature) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const valeur =
        e.target instanceof HTMLInputElement && e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      setValeurs((v) => ({ ...v, [champ]: valeur }));
    };

  const focusPremiereErreur = (e: ErreursCandidature) => {
    const premier = ORDRE.find((c) => e[c]);
    if (premier) formRef.current?.querySelector<HTMLElement>(`#candidature-${premier}`)?.focus();
  };

  const soumettre = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (envoi) return;
    setTente(true);
    setEchec(null);

    const e = validerCandidature(valeurs, meta(cv), slugs);
    setErreurs(e);
    if (Object.keys(e).length > 0) {
      focusPremiereErreur(e);
      return;
    }

    const donnees = new FormData();
    donnees.append('prenom', valeurs.prenom.trim());
    donnees.append('nom', valeurs.nom.trim());
    donnees.append('telephone', valeurs.telephone.trim());
    donnees.append('courriel', valeurs.courriel.trim());
    donnees.append('poste', valeurs.poste);
    donnees.append('situation', valeurs.situation.trim());
    donnees.append('video', valeurs.video.trim());
    donnees.append('consentement', valeurs.consentement ? 'oui' : '');
    donnees.append(CHAMP_PIEGE, piege);
    donnees.append('cv', cv as File);

    setEnvoi(true);
    try {
      const reponse = await fetch('/api/carrieres', { method: 'POST', body: donnees });
      const resultat = (await reponse.json().catch(() => ({}))) as {
        ok?: boolean;
        erreurs?: ErreursCandidature;
        message?: string;
      };
      if (reponse.ok && resultat.ok) {
        setPrenomRecu(valeurs.prenom.trim());
        return;
      }
      if (resultat.erreurs && Object.keys(resultat.erreurs).length > 0) {
        setErreurs(resultat.erreurs);
        focusPremiereErreur(resultat.erreurs);
      }
      setEchec(resultat.message ?? MESSAGE_ECHEC);
    } catch {
      setEchec(MESSAGE_ECHEC);
    } finally {
      setEnvoi(false);
    }
  };

  if (prenomRecu) {
    return (
      <div ref={merciRef} tabIndex={-1} role="status" className="text-center py-8 focus:outline-none">
        <div className="mx-auto mb-6 w-16 h-16 rounded-full bg-neo/10 flex items-center justify-center">
          <CheckCircle2 size={32} className="text-neo" aria-hidden="true" />
        </div>
        <p className="text-xl font-semibold text-gray-900 leading-relaxed max-w-xl mx-auto">
          Merci {prenomRecu}, votre candidature a bien été reçue. Nous communiquerons avec les personnes retenues
          pour une entrevue.
        </p>
      </div>
    );
  }

  const aide = (champ: ChampCandidature, ...autres: string[]) =>
    [erreurs[champ] ? `candidature-${champ}-erreur` : '', ...autres].filter(Boolean).join(' ') || undefined;

  const nbCaracteres = valeurs.situation.length;

  return (
    <form ref={formRef} onSubmit={soumettre} noValidate className="relative space-y-6">
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">Votre candidature</h2>
        <p className="text-gray-600">Tous les champs sont obligatoires, sauf la vidéo de présentation.</p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="candidature-prenom" className={classeLibelle}>
            Prénom
          </label>
          <input
            id="candidature-prenom"
            type="text"
            autoComplete="given-name"
            maxLength={MAX_NOM}
            value={valeurs.prenom}
            onChange={changer('prenom')}
            aria-invalid={!!erreurs.prenom}
            aria-describedby={aide('prenom')}
            className={classeChamp(erreurs.prenom)}
          />
          <Erreur id="candidature-prenom-erreur" message={erreurs.prenom} />
        </div>
        <div>
          <label htmlFor="candidature-nom" className={classeLibelle}>
            Nom
          </label>
          <input
            id="candidature-nom"
            type="text"
            autoComplete="family-name"
            maxLength={MAX_NOM}
            value={valeurs.nom}
            onChange={changer('nom')}
            aria-invalid={!!erreurs.nom}
            aria-describedby={aide('nom')}
            className={classeChamp(erreurs.nom)}
          />
          <Erreur id="candidature-nom-erreur" message={erreurs.nom} />
        </div>
        <div>
          <label htmlFor="candidature-telephone" className={classeLibelle}>
            Téléphone
          </label>
          <input
            id="candidature-telephone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            maxLength={MAX_TELEPHONE}
            placeholder="450 000-0000"
            value={valeurs.telephone}
            onChange={changer('telephone')}
            aria-invalid={!!erreurs.telephone}
            aria-describedby={aide('telephone')}
            className={classeChamp(erreurs.telephone)}
          />
          <Erreur id="candidature-telephone-erreur" message={erreurs.telephone} />
        </div>
        <div>
          <label htmlFor="candidature-courriel" className={classeLibelle}>
            Courriel
          </label>
          <input
            id="candidature-courriel"
            type="email"
            autoComplete="email"
            inputMode="email"
            maxLength={MAX_COURRIEL}
            placeholder="vous@exemple.com"
            value={valeurs.courriel}
            onChange={changer('courriel')}
            aria-invalid={!!erreurs.courriel}
            aria-describedby={aide('courriel')}
            className={classeChamp(erreurs.courriel)}
          />
          <Erreur id="candidature-courriel-erreur" message={erreurs.courriel} />
        </div>
      </div>

      <div>
        <label htmlFor="candidature-poste" className={classeLibelle}>
          Poste visé
        </label>
        <select
          id="candidature-poste"
          value={valeurs.poste}
          onChange={changer('poste')}
          aria-invalid={!!erreurs.poste}
          aria-describedby={aide('poste')}
          className={classeChamp(erreurs.poste)}
        >
          {postes.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.titre}
            </option>
          ))}
        </select>
        <Erreur id="candidature-poste-erreur" message={erreurs.poste} />
      </div>

      <div>
        <label htmlFor="candidature-situation" className={classeLibelle}>
          Une situation où vous avez réglé un problème par vous-même
        </label>
        <textarea
          id="candidature-situation"
          rows={6}
          maxLength={MAX_SITUATION}
          value={valeurs.situation}
          onChange={changer('situation')}
          aria-invalid={!!erreurs.situation}
          aria-describedby={aide('situation', 'candidature-situation-compteur')}
          className={`${classeChamp(erreurs.situation)} resize-y min-h-[9rem]`}
        />
        <div className="flex items-start justify-between gap-4">
          <Erreur id="candidature-situation-erreur" message={erreurs.situation} />
          <p
            id="candidature-situation-compteur"
            className={`mt-1.5 ml-auto shrink-0 text-sm tabular-nums ${
              nbCaracteres >= MAX_SITUATION ? 'text-red-600 font-semibold' : 'text-gray-500'
            }`}
          >
            {nbCaracteres.toLocaleString('fr-CA')} / {MAX_SITUATION.toLocaleString('fr-CA')} caractères
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="candidature-cv" className={classeLibelle}>
          CV
        </label>
        <input
          id="candidature-cv"
          type="file"
          accept={ACCEPT_CV}
          onChange={(e) => setCv(e.target.files?.[0] ?? null)}
          aria-invalid={!!erreurs.cv}
          aria-describedby={aide('cv', 'candidature-cv-aide')}
          className={`block w-full rounded-xl border border-dashed bg-gray-50 p-3 text-sm text-gray-600 transition focus:outline-none focus:ring-2 focus:ring-neo focus:border-transparent file:mr-4 file:cursor-pointer file:rounded-full file:border-0 file:bg-neo/10 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-neo-700 hover:file:bg-neo/20 ${
            erreurs.cv ? 'border-red-400' : 'border-gray-300'
          }`}
        />
        <p id="candidature-cv-aide" className="mt-1.5 text-sm text-gray-500">
          PDF, DOC ou DOCX, 4 Mo au maximum.
        </p>
        <Erreur id="candidature-cv-erreur" message={erreurs.cv} />
      </div>

      <div>
        <label htmlFor="candidature-video" className={classeLibelle}>
          Vidéo de présentation <span className="font-normal text-gray-500">(facultatif)</span>
        </label>
        <p id="candidature-video-aide" className="mb-2 text-sm text-gray-500 leading-relaxed">
          Ça nous aide beaucoup à sentir votre personnalité. Une à deux minutes suffisent :
          présentez-vous et dites-nous pourquoi ce poste vous intéresse. Collez le lien de votre vidéo Loom,
          YouTube (non répertoriée), Vimeo ou Google Drive.
        </p>
        <input
          id="candidature-video"
          type="url"
          inputMode="url"
          autoComplete="url"
          maxLength={MAX_LIEN_VIDEO}
          placeholder="https://"
          value={valeurs.video}
          onChange={changer('video')}
          aria-invalid={!!erreurs.video}
          aria-describedby={aide('video', 'candidature-video-aide')}
          className={classeChamp(erreurs.video)}
        />
        <Erreur id="candidature-video-erreur" message={erreurs.video} />
        <AideVideo />
      </div>

      {/* Champ piège : invisible et hors de la navigation au clavier. Un humain le laisse vide. */}
      <div aria-hidden="true" className="absolute -left-[10000px] top-auto w-px h-px overflow-hidden">
        <label htmlFor={`candidature-${CHAMP_PIEGE}`}>Site web</label>
        <input
          id={`candidature-${CHAMP_PIEGE}`}
          type="text"
          name={CHAMP_PIEGE}
          tabIndex={-1}
          autoComplete="off"
          value={piege}
          onChange={(e) => setPiege(e.target.value)}
        />
      </div>

      <div>
        <div className="flex items-start gap-3">
          <input
            id="candidature-consentement"
            type="checkbox"
            checked={valeurs.consentement}
            onChange={changer('consentement')}
            aria-invalid={!!erreurs.consentement}
            aria-describedby={aide('consentement')}
            className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded accent-neo focus:outline-none focus-visible:ring-2 focus-visible:ring-neo focus-visible:ring-offset-2"
          />
          <label htmlFor="candidature-consentement" className="text-sm text-gray-700 leading-relaxed cursor-pointer">
            {TEXTE_CONSENTEMENT}
          </label>
        </div>
        <Erreur id="candidature-consentement-erreur" message={erreurs.consentement} />
      </div>

      {echec && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {echec}
        </p>
      )}

      <button
        type="submit"
        disabled={envoi}
        aria-busy={envoi}
        className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-8 py-3 text-base font-semibold rounded-full bg-neo text-white shadow-lg transition-all duration-300 hover:bg-neo-600 hover:shadow-neo/40 hover:-translate-y-1 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-neo focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0"
      >
        Envoyer ma candidature
        {envoi ? (
          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
        ) : (
          <Send size={18} aria-hidden="true" />
        )}
        {envoi && <span className="sr-only">Envoi en cours</span>}
      </button>
    </form>
  );
}
