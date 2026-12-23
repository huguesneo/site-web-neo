'use client';
import { AlertCircle, Loader2 } from 'lucide-react';
import { modeSimule } from '@/lib/continuite/api';

export function Chargement({ texte = 'Chargement des forfaits…' }: { texte?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-gray-500">
      <Loader2 className="w-5 h-5 animate-spin text-neo" aria-hidden="true" />
      <span>{texte}</span>
    </div>
  );
}

export function MessageErreur({ message, onReessayer }: { message: string; onReessayer?: () => void }) {
  return (
    <div role="alert" className="flex gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-red-800">
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="text-sm leading-relaxed">
        <p>{message}</p>
        {onReessayer && (
          <button type="button" onClick={onReessayer} className="mt-2 font-bold underline underline-offset-2">
            Réessayer
          </button>
        )}
      </div>
    </div>
  );
}

// À la place du formulaire quand un paiement est peut-être passé. La seule
// sortie est de nous écrire.
export function PaiementBloque({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-3">
      <MessageErreur message={message} />
      <a
        href="mailto:info@neoperformance.ca"
        className="self-center inline-flex items-center min-h-11 text-[15px] font-bold text-[#007F78] underline underline-offset-[3px]"
      >
        Nous écrire
      </a>
    </div>
  );
}

// Bandeau visible seulement en simulation locale (voir lib/continuite/mock.ts).
export function BandeauSimulation() {
  if (!modeSimule) return null;
  return (
    <div className="bg-amber-100 text-amber-900 text-center text-xs font-bold px-4 py-2">
      Simulation locale : réponses et paiement simulés
    </div>
  );
}
