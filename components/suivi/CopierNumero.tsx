'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Le numéro de suivi, facile à sélectionner et à copier. */
export default function CopierNumero({ numero }: { numero: string }) {
  const [etat, setEtat] = useState<'pret' | 'copie' | 'refuse'>('pret');
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(numero);
      setEtat('copie');
      setTimeout(() => setEtat('pret'), 2500);
    } catch {
      setEtat('refuse'); // navigateur intégré d'une app : la copie est parfois bloquée
    }
  };
  const Icone = etat === 'copie' ? Check : Copy;
  return (
    <div className="mt-8 rounded-2xl bg-[#E8F1F0] px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p className="m-0 min-w-0">
          <span className="block text-[15px] text-[#3F5957]">Numéro de suivi</span>
          <span className="block text-xl font-bold tabular-nums break-all select-all">{numero}</span>
        </p>
        <button
          type="button"
          onClick={copier}
          className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full bg-white text-[15px] font-bold text-[#006F69] cursor-pointer transition-colors hover:bg-[#C6EDEA] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#006F69]"
        >
          <Icone className="w-4 h-4" aria-hidden="true" />
          {etat === 'copie' ? 'Copié' : 'Copier'}
        </button>
      </div>
      <p role="status" className={etat === 'refuse' ? 'm-0 mt-2 text-[15px] text-[#3F5957]' : 'sr-only'}>
        {etat === 'copie' ? 'Numéro copié.' : etat === 'refuse' ? 'La copie est bloquée ici. Appuie longtemps sur le numéro pour le copier.' : ''}
      </p>
    </div>
  );
}
