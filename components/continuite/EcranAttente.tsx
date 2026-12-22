'use client';
import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';

// Par-dessus la page pendant que le serveur confirme ou vérifie un paiement :
// rien n'est cliquable, et la cliente sait qu'elle ne doit pas fermer la page.
export default function EcranAttente({ texte }: { texte: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[999] flex flex-col items-center justify-center gap-4 bg-white/95 px-6 text-center outline-none"
    >
      <Loader2 className="w-10 h-10 animate-spin text-[#007F78]" aria-hidden="true" />
      <p className="m-0 text-lg font-bold text-[#1A1A1A]">Un instant…</p>
      <p className="m-0 max-w-sm text-[15px] leading-relaxed text-[#4A5455]">{texte} Ne ferme pas cette page.</p>
    </div>
  );
}
