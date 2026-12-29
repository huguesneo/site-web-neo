import type { Metadata } from 'next';
import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import CopierNumero from '@/components/suivi/CopierNumero';
import { LOGO_URL } from '@/constants';
import { lienTransporteur, lireSuivi, type Lecture } from '@/lib/suivi';

// Page privée, ouverte par le lien « Suivre ton colis » du courriel. Jamais indexée, absente
// du sitemap, sans menu ni script tiers (voir SiteChrome). Lue à chaque visite.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Suivre ton colis',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

const LIEN =
  'font-bold text-[#006F69] underline underline-offset-[3px] rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#006F69]';
const BOUTON =
  'inline-flex items-center justify-center gap-2 w-full sm:w-auto min-h-14 px-8 rounded-full bg-[#006F69] text-white text-[17px] font-bold transition-colors hover:bg-[#0E3F3D] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#006F69]';

function textes(lecture: Lecture): { titre: string; texte: string } {
  if (lecture.type === 'inconnu')
    return { titre: 'Ce lien ne fonctionne pas.', texte: 'Ouvre-le directement depuis ton courriel de commande. S’il ne marche toujours pas, écris-nous et on regarde ça avec toi.' };
  if (lecture.type === 'panne')
    return { titre: 'On n’arrive pas à lire ton suivi.', texte: 'Le problème vient de nous, pas de ton lien. Recharge la page dans quelques minutes.' };
  const { etat, transporteur } = lecture.suivi;
  if (etat === 'preparation')
    return { titre: 'Ton colis n’est pas encore en route.', texte: 'On le prépare. Garde ce lien : ton numéro de suivi apparaîtra ici dès qu’on l’aura.' };
  if (etat === 'partie')
    return { titre: 'Ton colis est parti.', texte: 'On n’a pas encore son numéro de suivi. Reviens un peu plus tard, ou écris-nous si tu veux qu’on vérifie.' };
  return { titre: `Ton colis voyage avec ${transporteur}.`, texte: 'Si ton colis vient de partir, le suivi peut prendre un peu de temps à s’afficher.' };
}

export default async function Page({ params }: { params: Promise<{ cle: string }> }) {
  const lecture = await lireSuivi((await params).cle);
  const { titre, texte } = textes(lecture);
  const numero = lecture.type === 'ok' && lecture.suivi.etat === 'suivi' ? lecture.suivi.numero : null;
  const transporteur = lecture.type === 'ok' ? lecture.suivi.transporteur : null;
  const lien = numero && lienTransporteur(transporteur, numero);
  const aColler = transporteur?.toUpperCase() === 'ICS';

  return (
    <div className="min-h-dvh flex flex-col bg-[#E8F1F0] text-[#0E3F3D]">
      <header className="px-6 pt-8 sm:pt-10">
        <a href="/" aria-label="NEO Performance, accueil" className="block w-fit mx-auto rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-4 focus-visible:ring-[#006F69]">
          <Image src={LOGO_URL} alt="NEO Performance" width={150} height={50} priority className="h-10 w-auto" />
        </a>
      </header>
      <main className="flex-1 w-full max-w-2xl mx-auto px-5 py-10 sm:py-16">
        <div className="bg-white rounded-3xl px-6 py-10 sm:px-12 sm:py-14">
          <h1 className="m-0 text-[2rem] sm:text-[2.75rem] leading-[1.08] tracking-[-0.03em] font-extrabold text-balance break-words">{titre}</h1>
          <p className="m-0 mt-5 max-w-prose text-[17px] leading-relaxed text-[#3F5957] text-pretty">{texte}</p>
          {numero && (
            <>
              <CopierNumero numero={numero} />
              {lien && (
                <a href={lien} target="_blank" rel="noreferrer" className={`${BOUTON} mt-6`}>
                  Voir où est mon colis
                  <ArrowUpRight className="w-5 h-5" aria-hidden="true" />
                  <span className="sr-only">(s’ouvre dans un nouvel onglet)</span>
                </a>
              )}
              {aColler && <p className="m-0 mt-4 text-[15px] leading-relaxed text-[#3F5957]">Copie d’abord ton numéro : tu devras le coller sur le site d’ICS.</p>}
            </>
          )}
        </div>
        <p className="m-0 mt-8 px-1 text-center text-[15px] leading-relaxed text-[#3F5957]">
          Une question sur ta commande ? <span className="whitespace-nowrap">Écris-nous</span> à{' '}
          <a href="mailto:info@neoperformance.ca" className={LIEN}>info@neoperformance.ca</a> ou appelle au{' '}
          <a href="tel:+14504864006" className={`${LIEN} whitespace-nowrap`}>450 486-4006</a>.
        </p>
      </main>
    </div>
  );
}
