'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { AlertCircle, CheckCircle2, CreditCard, Info, Link2Off, Loader2, ShieldCheck } from 'lucide-react';
import { LOGO_URL } from '@/constants';
import { accepterOffre, annulerAbonnement, lireAbonnement, ouvrirNouvelleCarte } from '@/lib/abonnement/api';
import {
  LIEN_INVALIDE,
  URL_APP_WEB,
  apresFenetre,
  aujourdhuiMontreal,
  avantFenetre,
  avisAnnulation,
  choixAnnulation,
  lienApp,
  memeAnnonce,
  offre50,
  peutChangerCarte,
  prendreJeton,
  prochainPaiement,
  texteCarte,
  texteOffre,
  texteOffreAcceptee,
  texteStatut,
  type Abonnement,
  type Avis,
  type Montant,
  tropTot,
} from '@/lib/abonnement/logique';
import { argent, dateLongue } from '@/lib/continuite/contenu';
import { payer } from '@/lib/helcim/paiement';
import EcranAttente from '@/components/continuite/EcranAttente';
import { Chargement, MessageErreur } from '@/components/continuite/Etats';

/*
  « Ton abonnement » : la carte, le montant dû, les paiements passés, une
  nouvelle carte, l'annulation ou un autre forfait. Léo s'annule ici, après une
  offre de 50 % s'il y a droit ; NEO Continuité, dans l'app. Les règles et les textes sont dans
  lib/abonnement/logique.ts ; tout vient de l'endpoint `abonnement-carte`.

  Aucun <Link> ici : Next.js précharge ses liens en joignant l'état de la page,
  adresse d'arrivée comprise.
*/

const CLE_JETON = 'neo_abonnement_jeton';

type Vue = { type: 'chargement' | 'invalide' | 'annulee' | 'pret' } | { type: 'erreur'; message: string };

const BOUTON =
  'flex items-center justify-center gap-2 w-full min-h-14 px-6 rounded-full border-2 text-[17px] font-bold disabled:opacity-60 disabled:cursor-wait focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#007F78]';
const BOUTON_PLEIN = `${BOUTON} border-[#007F78] bg-[#007F78] text-white hover:bg-[#00615C] hover:border-[#00615C]`;
const BOUTON_CONTOUR = `${BOUTON} border-[#1A1A1A] bg-white text-[#1A1A1A] hover:bg-[#F3F5F5]`;
const LIEN_TEXTE =
  'self-start inline-flex items-center min-h-11 text-[15px] font-bold text-[#007F78] underline underline-offset-[3px] disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#007F78]';

function Bloc({ titre, children }: { titre?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-[22px] p-5 sm:p-7 border border-[#DCE5E5] flex flex-col gap-4">
      {titre && <h2 className="m-0 text-lg font-extrabold">{titre}</h2>}
      {children}
    </section>
  );
}

const COULEURS = {
  succes: { classe: 'border-[#9FDCD8] bg-white text-[#1A1A1A]', Icone: CheckCircle2, icone: 'text-[#007F78]' },
  attention: { classe: 'border-amber-300 bg-amber-50 text-amber-900', Icone: Info, icone: '' },
  erreur: { classe: 'border-red-200 bg-red-50 text-red-800', Icone: AlertCircle, icone: '' },
};

// Le résultat du dernier geste. Prend le focus : il remplace l'écran d'attente.
function Resultat({ avis }: { avis: Avis }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: 'center' });
  }, [avis]);
  const { classe, Icone, icone } = COULEURS[avis.ton];
  return (
    <div ref={ref} tabIndex={-1} role="alert" className={`flex gap-3 rounded-2xl border px-5 py-4 outline-none ${classe}`}>
      <Icone className={`w-5 h-5 shrink-0 mt-0.5 ${icone}`} aria-hidden="true" />
      <p className="m-0 min-w-0 text-[15px] leading-relaxed break-words">{avis.texte}</p>
    </div>
  );
}

function Fin({ titre, texte }: { titre: string; texte: string }) {
  return (
    <div role="status" className="min-h-[50vh] flex flex-col items-center justify-center text-center">
      <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center mb-5">
        <Link2Off className="w-8 h-8 text-[#007F78]" aria-hidden="true" />
      </div>
      <h1 className="m-0 text-[26px] sm:text-3xl font-extrabold">{titre}</h1>
      <p className="m-0 mt-3 max-w-md text-[17px] leading-relaxed text-[#4A5455] break-words">{texte}</p>
      <a href={URL_APP_WEB} className={`${BOUTON_PLEIN} mt-7 max-w-xs`}>
        Ouvrir l’app NEO
      </a>
    </div>
  );
}

const AbonnementCarte: React.FC = () => {
  const jeton = useRef<string | null | undefined>(undefined);
  const [vue, setVue] = useState<Vue>({ type: 'chargement' });
  const [abonnement, setAbonnement] = useState<Abonnement | null>(null);
  const [avis, setAvis] = useState<Avis | null>(null);
  const [attente, setAttente] = useState<string | null>(null);
  const [occupe, setOccupe] = useState<'carte' | 'annulation' | 'offre' | null>(null);
  // Annuler : l'offre de 50 % (Léo, si elle y a droit), puis la confirmation.
  const [etape, setEtape] = useState<{ type: 'offre'; offre: Montant } | { type: 'confirmation' } | null>(null);
  // Issue incertaine : plus de nouvelle carte ici, même quand l'avis est remplacé par un autre.
  const [carteBloquee, setCarteBloquee] = useState(false);
  const refEtape = useRef<HTMLHeadingElement>(null);
  // « Oui, annuler » apparaît sous le doigt qui vient de toucher « Non merci » : un double-clic ne doit pas annuler.
  const confirmationDepuis = useRef(0);

  /** Relit l'abonnement. `null` : la vue dit déjà pourquoi il n'y a rien à montrer. */
  const charger = useCallback(async (): Promise<Abonnement | null> => {
    const r = await lireAbonnement(jeton.current!);
    if (r.type === 'ok') {
      setAbonnement(r.abonnement);
      setVue({ type: 'pret' });
      return r.abonnement;
    }
    if (r.type === 'invalide') {
      setAvis(null);
      setVue({ type: 'invalide' });
    } else {
      setVue({ type: 'erreur', message: r.message });
    }
    return null;
  }, []);

  useEffect(() => {
    // La barre d'adresse tout de suite. Puis, une fois Next.js démarré, sa copie de
    // l'adresse d'arrivée (dans history.state, qu'il relit) : sans ça, son routeur
    // garderait le jeton et pourrait le remettre dans l'adresse.
    const nettoyer = (adresse: string) => {
      const arrivee = window.location.pathname + window.location.search;
      window.history.replaceState(window.history.state, '', adresse);
      setTimeout(() => {
        const etat = JSON.stringify(window.history.state).replaceAll(arrivee, adresse);
        window.history.replaceState(JSON.parse(etat), '', adresse);
        window.history.replaceState(null, '', adresse);
      }, 0);
    };
    if (jeton.current === undefined) {
      jeton.current = prendreJeton({
        href: window.location.href,
        nettoyer,
        garder: (j) => window.sessionStorage.setItem(CLE_JETON, j),
        relire: () => window.sessionStorage.getItem(CLE_JETON),
      });
    }
    if (jeton.current) void charger();
    else setVue({ type: 'invalide' });
  }, [charger]);

  // Un lien refusé ne resservira pas.
  useEffect(() => {
    if (vue.type !== 'invalide' && vue.type !== 'annulee') return;
    try {
      window.sessionStorage.removeItem(CLE_JETON);
    } catch {
      // stockage bloqué
    }
  }, [vue]);

  useEffect(() => {
    if (etape) refEtape.current?.focus();
    // L'offre est plus haute que l'écran restant : ses deux boutons doivent se voir.
    if (etape?.type === 'offre') refEtape.current?.parentElement?.scrollIntoView({ block: 'center' });
  }, [etape]);

  const reessayer = () => {
    setVue({ type: 'chargement' });
    void charger();
  };

  const changerCarte = async () => {
    const vu = abonnement!;
    setAvis(null);
    setEtape(null);
    setOccupe('carte');
    try {
      // La page est peut-être ouverte depuis longtemps : ce qu'elle annonce doit être vrai au clic.
      const frais = await charger();
      if (!frais) return;
      if (!peutChangerCarte(frais)) {
        setAvis({ ton: 'attention', texte: 'Ton abonnement a changé depuis l’ouverture de cette page.', peutReessayer: true });
        return;
      }
      if (!memeAnnonce(vu, frais)) {
        setAvis({ ton: 'attention', texte: 'Ton abonnement a changé depuis l’ouverture de cette page. Vérifie le montant dû, puis appuie de nouveau sur « Changer ma carte ».', peutReessayer: true });
        return;
      }
      const o = await ouvrirNouvelleCarte(jeton.current!);
      if (o.type === 'invalide') return setVue({ type: 'invalide' });
      if (o.type === 'erreur') return setAvis({ ton: 'erreur', texte: o.message, peutReessayer: true });

      const issue = await payer({
        checkoutToken: o.checkoutToken,
        onAttente: (quoi) =>
          setAttente(
            quoi === 'verification'
              ? 'On vérifie si ta carte a été enregistrée.'
              : frais.montant_du_cents > 0
                ? 'On enregistre ta carte, puis on débite le montant dû.'
                : 'On enregistre ta carte.',
          ),
      });
      const suite = apresFenetre(issue, issue.debite);
      setAvis(suite);
      if (!suite.peutReessayer) setCarteBloquee(true);
      if (issue.etat === 'approuve' || issue.etat === 'erreur') await charger();
    } finally {
      setAttente(null);
      setOccupe(null);
    }
  };

  const demanderAnnulation = async () => {
    setAvis(null);
    setOccupe('annulation');
    const frais = await charger();
    setOccupe(null);
    if (!frais?.annulation.possible) return;
    const offre = offre50(frais);
    setEtape(offre ? { type: 'offre', offre } : { type: 'confirmation' });
  };

  const prendreOffre = async (annoncee: Montant) => {
    setAvis(null);
    setOccupe('offre');
    try {
      // Comme pour la carte : la date et le montant annoncés doivent être vrais au clic.
      // Offre disparue : peut-être acceptée, réponse perdue. Le serveur le dira.
      const avant = await charger();
      if (!avant) return;
      const offre = offre50(avant);
      if (offre && (offre.date !== annoncee.date || offre.montant_cents !== annoncee.montant_cents)) {
        setEtape({ type: 'offre', offre });
        return setAvis({ ton: 'attention', texte: 'Ton prochain paiement a changé depuis l’ouverture de cette page. Vérifie la date et le montant du rabais, puis choisis de nouveau.', peutReessayer: true });
      }
      const r = await accepterOffre(jeton.current!);
      if (r.type === 'invalide') return setVue({ type: 'invalide' });
      // L'offre reste à l'écran : la redemander est sans risque.
      if (r.type === 'erreur') return setAvis({ ton: 'erreur', texte: r.message, peutReessayer: true });
      setEtape(null);
      const frais = await charger();
      if (r.type === 'refus') return setAvis({ ton: 'erreur', texte: r.message, peutReessayer: true });
      setAvis({ ton: 'succes', texte: texteOffreAcceptee((frais && prochainPaiement(frais)) ?? annoncee), peutReessayer: true });
    } finally {
      setOccupe(null);
    }
  };

  const demanderConfirmation = () => {
    confirmationDepuis.current = Date.now();
    setEtape({ type: 'confirmation' });
  };

  const annuler = async () => {
    if (tropTot(confirmationDepuis.current)) return;
    setAvis(null);
    setOccupe('annulation');
    try {
      const r = await annulerAbonnement(jeton.current!);
      if (r.type === 'invalide') return setVue({ type: 'invalide' });
      if (r.type === 'erreur') return setAvis({ ton: 'erreur', texte: r.message, peutReessayer: true });
      setEtape(null);
      if (r.type === 'refus') {
        await charger();
        return setAvis({ ton: 'erreur', texte: r.message, peutReessayer: true });
      }
      const suite = await lireAbonnement(jeton.current!);
      // Terminé tout de suite : le lien ne montre plus rien.
      if (suite.type === 'invalide') return setVue({ type: 'annulee' });
      if (suite.type === 'ok') setAbonnement(suite.abonnement);
      else setVue({ type: 'erreur', message: suite.message });
      setAvis({ ton: 'succes', texte: 'Ton annulation est enregistrée.', peutReessayer: true });
    } finally {
      setOccupe(null);
    }
  };

  let contenu: React.ReactNode;
  if (vue.type === 'chargement') {
    contenu = <Chargement texte="Chargement de ton abonnement…" />;
  } else if (vue.type === 'invalide') {
    contenu = <Fin titre="Lien expiré" texte={LIEN_INVALIDE} />;
  } else if (vue.type === 'annulee') {
    contenu = <Fin titre="Ton abonnement est annulé" texte="Rien d’autre ne sera débité. Merci d’avoir fait un bout de chemin avec nous." />;
  } else if (vue.type === 'erreur' || !abonnement) {
    contenu = (
      <>
        {avis && <Resultat avis={avis} />}
        <MessageErreur message={vue.type === 'erreur' ? vue.message : ''} onReessayer={reessayer} />
      </>
    );
  } else {
    const a = abonnement;
    const statut = texteStatut(a.statut);
    const annulation = choixAnnulation(a);
    const prochain = prochainPaiement(a);
    contenu = (
      <>
        <h1 className="m-0 text-[clamp(26px,4.4vw,36px)] leading-[1.15] font-extrabold tracking-[-0.02em]">Ton abonnement</h1>
        {avis && <Resultat avis={avis} />}

        <Bloc>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="m-0 text-lg font-extrabold">{a.forfait}</p>
            {statut && (
              <span className={`px-3 py-1 rounded-full text-[13px] font-bold ${a.statut === 'en_retard' || a.statut === 'suspendu' ? 'bg-amber-100 text-amber-900' : 'bg-[#EBF8F7] text-[#00615C]'}`}>
                {statut}
              </span>
            )}
          </div>
          <dl className="m-0 flex flex-col gap-3 text-[15px]">
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <dt className="text-[#4A5455]">Carte actuelle</dt>
              <dd className="m-0 font-semibold">{texteCarte(a.carte)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <dt className="text-[#4A5455]">Montant dû</dt>
              <dd className="m-0 font-semibold">
                {a.montant_du_cents > 0
                  ? `${argent(a.montant_du_cents)}, taxes comprises`
                  : a.en_verification
                    ? 'Paiement en cours de vérification'
                    : 'Rien à payer'}
              </dd>
            </div>
            {prochain && (
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                <dt className="text-[#4A5455]">Prochain paiement</dt>
                <dd className="m-0 font-semibold">
                  {dateLongue(prochain.date)}&nbsp;: {argent(prochain.montant_cents)}, taxes comprises
                </dd>
              </div>
            )}
          </dl>
        </Bloc>

        {(!carteBloquee || !peutChangerCarte(a)) && (
          <Bloc titre="Ta carte">
            <p id="avant-carte" className="m-0 text-[15px] leading-relaxed text-[#4A5455]">
              {avantFenetre(a)}
            </p>
            {peutChangerCarte(a) && (
              <>
                <button type="button" onClick={changerCarte} disabled={!!occupe} aria-describedby="avant-carte" className={BOUTON_PLEIN}>
                  {occupe === 'carte' ? (
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CreditCard className="w-5 h-5" aria-hidden="true" />
                  )}
                  {occupe === 'carte' ? 'Ouverture…' : 'Changer ma carte'}
                </button>
                <p className="m-0 text-[13px] text-[#4A5455] flex items-center justify-center gap-2 text-center">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[#007F78]" aria-hidden="true" />
                  Paiement sécurisé. Ta carte n’est jamais conservée par NEO.
                </p>
              </>
            )}
          </Bloc>
        )}

        <Bloc titre="Tes paiements">
          {a.paiements.length === 0 ? (
            <p className="m-0 text-[15px] text-[#4A5455]">Aucun paiement pour le moment.</p>
          ) : (
            <ul className="m-0 p-0 list-none text-[15px]">
              {a.paiements.map((p, i) => (
                <li key={`${p.date}-${i}`} className="flex justify-between gap-4 py-2.5 border-t border-[#EEF2F2] first:border-t-0">
                  <span className="text-[#4A5455]">{dateLongue(p.date)}</span>
                  <span className="font-semibold whitespace-nowrap">{argent(p.montant_cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </Bloc>

        {annulation.type === 'app' && (
          <Bloc titre="Ton forfait">
            <p className="m-0 text-[15px] leading-relaxed text-[#4A5455]">
              Un autre forfait ou une autre durée : tu vois le prix et la date avant de confirmer, dans l’app NEO.
            </p>
            <a href={lienApp('changer')} className={BOUTON_CONTOUR}>
              Changer de forfait
            </a>
          </Bloc>
        )}

        <Bloc titre="Annuler">
          {annulation.type === 'app' ? (
            <>
              <p className="m-0 text-[15px] leading-relaxed text-[#4A5455]">
                L’annulation se fait dans l’app NEO, avec ton compte. Tu n’arrives pas à te connecter&nbsp;? Écris-nous à info@neoperformance.ca.
              </p>
              <a href={lienApp('annuler')} className={LIEN_TEXTE}>
                Annuler mon abonnement
              </a>
            </>
          ) : annulation.type !== 'possible' ? (
            <p className="m-0 text-[15px] leading-relaxed text-[#4A5455] break-words">{annulation.texte}</p>
          ) : etape?.type === 'offre' ? (
            <div role="group" aria-labelledby="titre-offre" className="flex flex-col gap-4">
              <h3 id="titre-offre" ref={refEtape} tabIndex={-1} className="m-0 text-base font-extrabold outline-none">
                On peut t’offrir 50&nbsp;% sur ton prochain paiement
              </h3>
              <p className="m-0 text-[15px] leading-relaxed text-[#4A5455]">{texteOffre(a, etape.offre)}</p>
              <button type="button" onClick={() => prendreOffre(etape.offre)} disabled={!!occupe} className={BOUTON_PLEIN}>
                {occupe === 'offre' && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                {occupe === 'offre' ? 'Un instant…' : <>Garder Léo avec 50&nbsp;% de rabais</>}
              </button>
              <button type="button" onClick={demanderConfirmation} disabled={!!occupe} className={BOUTON_CONTOUR}>
                Non merci, je veux annuler
              </button>
            </div>
          ) : etape ? (
            <div role="group" aria-labelledby="titre-annulation" className="flex flex-col gap-4">
              <h3 id="titre-annulation" ref={refEtape} tabIndex={-1} className="m-0 text-base font-extrabold outline-none">
                Veux-tu vraiment annuler ton abonnement ?
              </h3>
              <p className="m-0 text-[15px] leading-relaxed text-[#4A5455]">{avisAnnulation(a, aujourdhuiMontreal())}</p>
              <button type="button" onClick={() => setEtape(null)} disabled={!!occupe} className={BOUTON_PLEIN}>
                Garder mon abonnement
              </button>
              <button type="button" onClick={annuler} disabled={!!occupe} className={BOUTON_CONTOUR}>
                {occupe === 'annulation' && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                {occupe === 'annulation' ? 'Annulation…' : 'Oui, annuler'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={demanderAnnulation}
              disabled={!!occupe}
              className={LIEN_TEXTE}
            >
              Annuler mon abonnement
            </button>
          )}
        </Bloc>
      </>
    );
  }

  return (
    <div className="text-[#1A1A1A] bg-[#EBF8F7] w-full min-h-screen">
      {attente && <EcranAttente texte={attente} />}
      <div className="max-w-[640px] mx-auto px-4 sm:px-6 pt-8 pb-12 flex flex-col gap-5">
        <header className="flex items-center gap-3">
          <Image src={LOGO_URL} alt="NEO Performance" width={40} height={40} priority className="h-10 w-auto" />
        </header>
        <main className="flex flex-col gap-5">{contenu}</main>
        <footer className="pt-2 text-center text-[13px] text-[#4A5455]">
          Une question ?{' '}
          <a href="mailto:info@neoperformance.ca" className="text-[#007F78] font-semibold hover:text-[#00615C]">
            info@neoperformance.ca
          </a>
        </footer>
      </div>
    </div>
  );
};

export default AbonnementCarte;
