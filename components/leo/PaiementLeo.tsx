'use client';
import React, { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { vendre } from '@/lib/leo/api';
import type { Formule } from '@/lib/leo/logique';
import { noterFenetre, oublierFenetre } from '@/lib/leo/fenetre';
import { MESSAGE_COURRIEL_INVALIDE, courrielValide, normaliserCourriel } from '@/lib/evaluation-reprise/courriel';
import { payerVente } from '@/lib/continuite/blocage';
import { argent } from '@/lib/continuite/contenu';
import type { Coordonnees } from '@/lib/continuite/types';
import { verifierFenetre } from '@/lib/helcim/fenetre';
import { urlMerci, type Attente } from '@/lib/helcim/paiement';
import ChampsCoordonnees, {
  focusPremiereErreur,
  valider,
  type ErreursChamps,
} from '@/components/continuite/ChampsCoordonnees';
import EcranAttente from '@/components/continuite/EcranAttente';
import Turnstile from '@/components/continuite/Turnstile';
import { MessageErreur } from '@/components/continuite/Etats';

const VIDE: Coordonnees = { prenom: '', nom: '', courriel: '', telephone: '' };
const TOUS: (keyof Coordonnees)[] = ['prenom', 'nom', 'courriel', 'telephone'];

const TEXTES_ATTENTE: Record<Attente | 'merci', string> = {
  confirmation: 'On confirme ton paiement.',
  verification: 'On vérifie si un paiement est passé.',
  merci: 'On t’amène à ta confirmation.',
};

const RECAP: Record<Formule, { nom: string; suite: string }> = {
  mensuel: { nom: 'Léo · Mensuel', suite: 'Puis le même montant chaque mois, jusqu’à ce que tu annules.' },
  annuel: { nom: 'Léo · Annuel', suite: 'Puis le même montant chaque année, jusqu’à ce que tu annules.' },
};

type Props = {
  formule: Formule;
  totalCents: number;
  // La case de consentement de la page.
  consent: boolean;
  // Vrai du clic jusqu'à l'issue : la page fige alors la formule et le consentement.
  envoi: boolean;
  onEnvoi: (enCours: boolean) => void;
  // Le paiement est peut-être passé : la page retire tout formulaire.
  onBloque: (message: string) => void;
  // Le serveur ne vend pas par Helcim à ce courriel. Rien n'a été débité.
  onFormulaire: () => void;
};

/*
  Coordonnées, Turnstile, puis la fenêtre Helcim par-dessus la page. Mêmes
  protections que components/evaluation-reprise/Paiement.tsx.
*/
export default function PaiementLeo({ formule, totalCents, consent, envoi, onEnvoi, onBloque, onFormulaire }: Props) {
  const [coord, setCoord] = useState<Coordonnees>(VIDE);
  const [erreursChamps, setErreursChamps] = useState<ErreursChamps>({});
  // Le courriel est refusé par le serveur : proposer de nous écrire, juste dessous.
  const [courrielRefuse, setCourrielRefuse] = useState(false);
  const [turnstile, setTurnstile] = useState<string | null>(null);
  const [cleTurnstile, setCleTurnstile] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [attente, setAttente] = useState<Attente | 'merci' | null>(null);

  useEffect(() => setErreur(null), [formule]);

  // Le jeton Turnstile est à usage unique : on en demande un nouveau.
  const renouvelerTurnstile = () => {
    setTurnstile(null);
    setCleTurnstile((n) => n + 1);
  };

  const changer = (cle: keyof Coordonnees, valeur: string) => {
    setCoord((c) => ({ ...c, [cle]: valeur }));
    if (cle === 'courriel' && courrielRefuse) {
      setCourrielRefuse(false);
      setErreursChamps((e) => ({ ...e, courriel: undefined }));
    }
  };

  // Remplace la page, comme un retour de Stripe : « Précédent » ne ramène pas au paiement.
  const allerAuMerci = (sessionId: string) => {
    setAttente('merci');
    window.location.replace(urlMerci(sessionId));
  };

  const payerDansLaFenetre = async (checkoutToken: string, sessionId: string, pour: string) => {
    // Avant d'ouvrir : un rechargement pendant la fenêtre ne doit pas mener à GHL.
    noterFenetre();
    const issue = await payerVente({ checkoutToken, pour, onAttente: setAttente });
    if (issue.etat !== 'erreur') oublierFenetre();
    if (issue.etat === 'approuve') return allerAuMerci(sessionId);
    setAttente(null);
    if (issue.etat === 'erreur') return onBloque(issue.message);
    setErreur(issue.message);
    renouvelerTurnstile();
  };

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent || envoi) return;
    setErreur(null);
    setCourrielRefuse(false);
    const courriel = normaliserCourriel(coord.courriel);
    if (courriel !== coord.courriel) setCoord((c) => ({ ...c, courriel }));
    const errs = valider({ ...coord, courriel }, TOUS);
    if (courriel && !courrielValide(courriel)) errs.courriel = MESSAGE_COURRIEL_INVALIDE;
    setErreursChamps(errs);
    if (Object.keys(errs).length) {
      focusPremiereErreur(errs);
      return;
    }
    if (!turnstile) {
      setErreur('Complète la vérification de sécurité juste au-dessus du bouton.');
      return;
    }

    // Pour ne revérifier la fenêtre Helcim que si elle vient de manquer à cet achat.
    const pour = `leo ${courriel}`;

    onEnvoi(true);
    try {
      const panne = await verifierFenetre(pour);
      if (panne) {
        setErreur(panne);
        return;
      }
      const suite = await vendre({
        formule,
        prenom: coord.prenom.trim(),
        nom: coord.nom.trim(),
        courriel,
        telephone: coord.telephone.trim(),
        turnstile_token: turnstile,
      });
      if (suite.type === 'merci') return allerAuMerci(suite.sessionId);
      if (suite.type === 'formulaire') return onFormulaire();
      if (suite.type === 'helcim') return await payerDansLaFenetre(suite.checkoutToken, suite.sessionId, pour);
      if (suite.type === 'courriel') {
        const refus = { courriel: suite.message };
        setErreursChamps(refus);
        setCourrielRefuse(true);
        focusPremiereErreur(refus);
      } else {
        setErreur(suite.message);
      }
      renouvelerTurnstile();
    } catch {
      setErreur('Un problème est survenu. Réessaie dans un instant.');
      renouvelerTurnstile();
    } finally {
      onEnvoi(false);
    }
  };

  const recap = RECAP[formule];
  return (
    <form onSubmit={soumettre} noValidate className="flex flex-col gap-5 p-5 sm:p-8">
      {attente && <EcranAttente texte={TEXTES_ATTENTE[attente]} />}

      <div className="px-5 py-4 bg-[#EBF8F7] rounded-[14px] text-[15px] text-gray-900">
        <p className="flex flex-wrap justify-between gap-x-4 gap-y-1">
          <span className="font-bold">{recap.nom}</span>
          <span>
            <strong className="font-bold">{argent(totalCents)}</strong>, taxes comprises
          </span>
        </p>
        <p className="mt-1 text-[13px] text-[#4A5455]">{recap.suite}</p>
      </div>

      <div className="flex flex-col gap-4">
        <ChampsCoordonnees
          valeurs={coord}
          erreurs={erreursChamps}
          requis={TOUS}
          champs={['prenom', 'nom', 'courriel']}
          aide={{ courriel: 'Utilise le courriel de ton compte NEO.' }}
          onChange={changer}
        />
        {courrielRefuse && (
          <p className="-mt-2 text-sm leading-relaxed text-gray-700">
            Rien n’a été débité.{' '}
            <a
              href="mailto:info@neoperformance.ca"
              className="font-bold text-[#007F78] underline underline-offset-[3px]"
            >
              Écris-nous à info@neoperformance.ca
            </a>
          </p>
        )}
        <ChampsCoordonnees
          valeurs={coord}
          erreurs={erreursChamps}
          requis={TOUS}
          champs={['telephone']}
          onChange={changer}
        />
      </div>

      <Turnstile
        key={cleTurnstile}
        onJeton={setTurnstile}
        onErreur={() => setErreur('La vérification de sécurité n’a pas pu se charger. Recharge la page et réessaie.')}
      />

      <div aria-live="polite">{erreur && <MessageErreur message={erreur} />}</div>

      <button
        type="submit"
        disabled={envoi}
        className="flex items-center justify-center gap-2 w-full min-h-14 rounded-full border-2 border-[#007F78] bg-[#007F78] text-white text-[17px] font-bold hover:bg-[#00615C] hover:border-[#00615C] disabled:opacity-60 disabled:cursor-wait focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#007F78]"
      >
        {envoi && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
        {envoi ? 'Préparation du paiement…' : `Payer ${argent(totalCents)}`}
      </button>

      <p className="m-0 text-[13px] text-[#4A5455] flex items-center justify-center gap-2 text-center">
        <ShieldCheck className="w-4 h-4 shrink-0 text-[#007F78]" aria-hidden="true" />
        Paiement sécurisé. Ta carte n’est jamais conservée par NEO.
      </p>
    </form>
  );
}
