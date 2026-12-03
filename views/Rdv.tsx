'use client';
import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AlertCircle, ArrowRight, CalendarClock, CheckCircle2, Loader2, Phone } from 'lucide-react';
import { LOGO_URL } from '@/constants';
import {
  ErreurRdv,
  RdvInactif,
  confirmerRdv,
  dateRdv,
  deplacerRdv,
  lireRdv,
  modeSimule,
  type RdvPublic,
} from '@/lib/rdv/api';

/*
  Page publique /rdv/[code] : la personne qui a réservé sa rencontre découverte
  confirme sa présence ou la déplace. Lien envoyé par SMS (mobile d'abord).
  Plein écran, sans menu, chatbot ni bannière cookies (voir SiteChrome).

  Ouvrir la page fait seulement un GET (rdv-public) : la confirmation part au
  clic du bouton (rdv-confirmer), jamais au chargement.
*/

const TEL_AFFICHE = '(450) 486-4006';
const TEL_LIEN = 'tel:+14504864006';

type Etat =
  | { type: 'chargement' }
  | { type: 'rdv'; rdv: RdvPublic }
  | { type: 'inactif' }
  | { type: 'erreur' };

type Action = 'confirmer' | 'deplacer' | null;

function Carte({ children }: { children: React.ReactNode }) {
  return <div className="bg-white rounded-[20px] p-6 sm:p-8 shadow-sm">{children}</div>;
}

function BoutonPrincipal({
  onClick,
  enCours,
  desactive,
  children,
}: {
  onClick: () => void;
  enCours: boolean;
  desactive: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactive}
      aria-busy={enCours}
      className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 text-base sm:text-lg font-bold rounded-full bg-neo text-white hover:bg-neo-600 disabled:opacity-70 transition-colors"
    >
      {enCours && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

function BoutonDiscret({
  onClick,
  enCours,
  desactive,
  children,
}: {
  onClick: () => void;
  enCours: boolean;
  desactive: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactive}
      aria-busy={enCours}
      className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 text-[15px] font-semibold text-gray-600 underline underline-offset-4 decoration-gray-300 hover:text-gray-900 disabled:opacity-60"
    >
      {enCours && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

function MessageErreur({ onReessayer }: { onReessayer?: () => void }) {
  return (
    <div role="alert" className="flex gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-red-800 text-left">
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="text-[15px] leading-relaxed">
        <p>
          Nous n&apos;arrivons pas à joindre notre système pour le moment. Réessaie dans un instant ou appelle la
          clinique au{' '}
          <a href={TEL_LIEN} className="font-bold underline underline-offset-2 whitespace-nowrap">
            {TEL_AFFICHE}
          </a>
          .
        </p>
        {onReessayer && (
          <button type="button" onClick={onReessayer} className="mt-2 font-bold underline underline-offset-2">
            Réessayer
          </button>
        )}
      </div>
    </div>
  );
}

function RappelDate({ rdv }: { rdv: RdvPublic }) {
  const d = dateRdv(rdv.date);
  if (!d) return null;
  return (
    <div className="mt-6 flex items-center gap-3 rounded-2xl bg-neo/[.07] border border-neo/20 px-4 py-3 text-left">
      <CalendarClock className="w-5 h-5 text-neo-700 shrink-0" aria-hidden="true" />
      <p className="text-[15px] text-gray-800">
        <span className="font-bold">
          {d.jour.charAt(0).toUpperCase() + d.jour.slice(1)} à {d.heure}
        </span>
        <span className="block text-gray-600">Rencontre découverte en visioconférence</span>
      </p>
    </div>
  );
}

// Statut « en_attente »
function AConfirmer({
  rdv,
  action,
  onConfirmer,
  onDeplacer,
}: {
  rdv: RdvPublic;
  action: Action;
  onConfirmer: () => void;
  onDeplacer: () => void;
}) {
  const d = dateRdv(rdv.date);
  const avec = rdv.closer_prenom ?? 'un membre de notre équipe';
  return (
    <Carte>
      <h1 className="text-2xl sm:text-[28px] font-extrabold text-gray-900 leading-tight">
        Salut{rdv.prenom ? ` ${rdv.prenom}` : ''},
      </h1>
      <p className="mt-3 text-lg text-gray-700 leading-relaxed">
        {d ? (
          <>
            ta rencontre découverte est le <strong className="text-gray-900">{d.jour}</strong> à{' '}
            <strong className="text-gray-900">{d.heure}</strong>, en visioconférence avec {avec}.
          </>
        ) : (
          <>ta rencontre découverte aura lieu en visioconférence avec {avec}.</>
        )}
      </p>
      <div className="mt-8 flex flex-col gap-2">
        <BoutonPrincipal onClick={onConfirmer} enCours={action === 'confirmer'} desactive={action !== null}>
          Je confirme ma présence
        </BoutonPrincipal>
        <BoutonDiscret onClick={onDeplacer} enCours={action === 'deplacer'} desactive={action !== null}>
          Je dois déplacer ma rencontre
        </BoutonDiscret>
      </div>
    </Carte>
  );
}

// Statut « deplace » : clic sur déplacer, sans nouvelle heure choisie.
function DeplacementCommence({
  rdv,
  action,
  onConfirmer,
  onDeplacer,
}: {
  rdv: RdvPublic;
  action: Action;
  onConfirmer: () => void;
  onDeplacer: () => void;
}) {
  const d = dateRdv(rdv.date);
  return (
    <Carte>
      <h1 className="text-2xl sm:text-[28px] font-extrabold text-gray-900 leading-tight">
        Tu voulais déplacer ta rencontre{rdv.prenom ? `, ${rdv.prenom}` : ''} ?
      </h1>
      <p className="mt-3 text-lg text-gray-700 leading-relaxed">
        {d ? (
          <>
            Elle est toujours prévue le <strong className="text-gray-900">{d.jour}</strong> à{' '}
            <strong className="text-gray-900">{d.heure}</strong>. Choisis un nouveau moment qui te convient mieux.
          </>
        ) : (
          <>Choisis un nouveau moment qui te convient mieux.</>
        )}
      </p>
      <div className="mt-8 flex flex-col gap-2">
        <BoutonPrincipal onClick={onDeplacer} enCours={action === 'deplacer'} desactive={action !== null}>
          Choisir un nouveau moment
        </BoutonPrincipal>
        <BoutonDiscret onClick={onConfirmer} enCours={action === 'confirmer'} desactive={action !== null}>
          {d ? `Finalement, je garde le ${d.jour} à ${d.heure}` : 'Finalement, je garde ma rencontre'}
        </BoutonDiscret>
      </div>
    </Carte>
  );
}

// Statut « confirme »
function Confirme({ rdv, action, onDeplacer }: { rdv: RdvPublic; action: Action; onDeplacer: () => void }) {
  return (
    <Carte>
      <div className="text-center">
        <CheckCircle2 className="w-14 h-14 text-neo mx-auto" aria-hidden="true" />
        <h1 className="text-2xl sm:text-[28px] font-extrabold text-gray-900 mt-4 leading-tight">
          Merci{rdv.prenom ? ` ${rdv.prenom}` : ''}, ta place est confirmée.
        </h1>
        <p className="text-lg text-gray-700 mt-3 leading-relaxed">
          Tu recevras le lien de la rencontre avant l&apos;heure prévue.
        </p>
      </div>
      <RappelDate rdv={rdv} />
      <div className="mt-6">
        <BoutonDiscret onClick={onDeplacer} enCours={action === 'deplacer'} desactive={action !== null}>
          Je dois déplacer ma rencontre
        </BoutonDiscret>
      </div>
    </Carte>
  );
}

function Inactif() {
  return (
    <Carte>
      <div className="text-center">
        <h1 className="text-2xl sm:text-[28px] font-extrabold text-gray-900 leading-tight">
          Cette rencontre n&apos;est plus active.
        </h1>
        <p className="text-lg text-gray-700 mt-3 leading-relaxed">
          Tu peux réserver un nouveau moment pour ta rencontre découverte.
        </p>
        <Link
          href="/consultation"
          className="mt-8 w-full inline-flex items-center justify-center gap-2 px-6 py-4 text-base sm:text-lg font-bold rounded-full bg-neo text-white hover:bg-neo-600 transition-colors"
        >
          Réserver un nouveau moment
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </Link>
      </div>
    </Carte>
  );
}

const Rdv: React.FC<{ code: string }> = ({ code }) => {
  const [etat, setEtat] = useState<Etat>({ type: 'chargement' });
  const [action, setAction] = useState<Action>(null);
  const [erreurAction, setErreurAction] = useState(false);

  const charger = useCallback(() => {
    setEtat({ type: 'chargement' });
    let actif = true;
    lireRdv(code)
      .then((rdv) => actif && setEtat({ type: 'rdv', rdv }))
      .catch((e) => actif && setEtat({ type: e instanceof RdvInactif ? 'inactif' : 'erreur' }));
    return () => {
      actif = false;
    };
  }, [code]);

  useEffect(() => charger(), [charger]);

  const echec = (e: unknown) => {
    setAction(null);
    if (e instanceof RdvInactif) setEtat({ type: 'inactif' });
    else setErreurAction(true);
  };

  const confirmer = async () => {
    if (etat.type !== 'rdv' || action) return;
    setAction('confirmer');
    setErreurAction(false);
    try {
      await confirmerRdv(code);
      setEtat({ type: 'rdv', rdv: { ...etat.rdv, statut: 'confirme' } });
      setAction(null);
    } catch (e) {
      echec(e);
    }
  };

  const deplacer = async () => {
    if (etat.type !== 'rdv' || action) return;
    setAction('deplacer');
    setErreurAction(false);
    try {
      const lien = await deplacerRdv(code);
      // Le bouton reste en chargement jusqu'au changement de page.
      window.location.assign(lien);
    } catch (e) {
      echec(e);
    }
  };

  // Retour avec le bouton Précédent après la redirection : on relit l'état à jour.
  useEffect(() => {
    const auRetour = (ev: PageTransitionEvent) => {
      if (ev.persisted) {
        setAction(null);
        charger();
      }
    };
    window.addEventListener('pageshow', auRetour);
    return () => window.removeEventListener('pageshow', auRetour);
  }, [charger]);

  return (
    <div className="min-h-screen flex flex-col bg-[#EBF8F7]">
      {modeSimule && (
        <div className="bg-amber-100 text-amber-900 text-center text-xs font-bold px-4 py-2">
          Simulation locale : réponses simulées, rien n&apos;est enregistré
        </div>
      )}
      <header className="flex items-center justify-center px-4 py-5 bg-white border-b border-[#EEF2F2]">
        <Image src={LOGO_URL} alt="NEO Performance" width={44} height={44} priority className="h-11 w-auto" />
      </header>

      <main className="flex-grow px-4 pt-8 pb-12 sm:pt-16">
        <div className="mx-auto max-w-lg">
          {etat.type === 'chargement' && (
            <div role="status" className="flex items-center justify-center gap-3 py-16 text-gray-500">
              <Loader2 className="w-5 h-5 animate-spin text-neo" aria-hidden="true" />
              <span>Chargement de ta rencontre…</span>
            </div>
          )}
          {etat.type === 'erreur' && <MessageErreur onReessayer={charger} />}
          {etat.type === 'inactif' && <Inactif />}
          {etat.type === 'rdv' && (
            <>
              {etat.rdv.statut === 'confirme' ? (
                <Confirme rdv={etat.rdv} action={action} onDeplacer={deplacer} />
              ) : etat.rdv.statut === 'deplace' ? (
                <DeplacementCommence rdv={etat.rdv} action={action} onConfirmer={confirmer} onDeplacer={deplacer} />
              ) : (
                <AConfirmer rdv={etat.rdv} action={action} onConfirmer={confirmer} onDeplacer={deplacer} />
              )}
              {erreurAction && (
                <div className="mt-4">
                  <MessageErreur />
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <footer className="px-5 pt-6 pb-10 text-center text-[13px] leading-[1.7] text-[#4A5455]">
        <p className="m-0">NEO Performance · Brossard</p>
        <p className="m-0">
          Une question ?{' '}
          <a href={TEL_LIEN} className="inline-flex items-center gap-1 font-semibold text-[#007F78] hover:text-[#00615C]">
            <Phone className="w-3.5 h-3.5" aria-hidden="true" />
            {TEL_AFFICHE}
          </a>
        </p>
      </footer>
    </div>
  );
};

export default Rdv;
