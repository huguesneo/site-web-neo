import React from 'react';
import Section from '../components/Section';
import Button from '../components/Button';
import { Stagger, StaggerItem } from '../components/Reveal';
import type { Poste } from '../data/postes';
import { formaterDateLimite } from '../lib/carrieres';
import { ArrowRight, Briefcase, CalendarClock, DollarSign, MapPin } from 'lucide-react';

export const INTRO_CARRIERES =
  'Depuis 2015, NEO Performance accompagne plus de 15 000 personnes dans l\'optimisation de leur santé et de leur composition corporelle. Notre équipe réunit des naturopathes, des conseillers et du personnel de soutien qui partagent le même souci de la qualité. Nous recherchons des personnes fiables et autonomes qui souhaitent évoluer avec nous.';

/** Type, lieu et salaire d'un poste, en pastilles. Partagé avec la page du poste. */
export function InfosPoste({ poste, className = '' }: { poste: Poste; className?: string }) {
  const infos = [
    { icone: Briefcase, texte: poste.type },
    { icone: MapPin, texte: poste.lieu },
    { icone: DollarSign, texte: poste.salaire },
  ];
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {infos.map(({ icone: Icone, texte }) => (
        <li
          key={texte}
          className="inline-flex items-center gap-1.5 rounded-full bg-neo/10 px-3 py-1 text-sm font-semibold text-neo-700"
        >
          <Icone size={14} aria-hidden="true" />
          {texte}
        </li>
      ))}
    </ul>
  );
}

const Carrieres: React.FC<{ postes: Poste[] }> = ({ postes }) => {
  return (
    <>
      <div className="bg-gray-50 pt-32 pb-16">
        <div className="container mx-auto px-4 text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">Carrières</h1>
          <p className="text-gray-600 max-w-3xl mx-auto text-lg leading-relaxed">{INTRO_CARRIERES}</p>
        </div>
      </div>

      <Section noAnimation className="pt-12 md:pt-16">
        <div className="max-w-3xl mx-auto">
          {postes.length === 0 ? (
            <p className="rounded-3xl border border-gray-100 bg-gray-50 px-6 py-12 text-center text-lg text-gray-600">
              Aucun poste n&apos;est ouvert pour le moment. Revenez nous voir bientôt.
            </p>
          ) : (
            <>
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Postes ouverts</h2>
              <Stagger className="space-y-6" gap={0.08}>
                {postes.map((poste) => (
                  <StaggerItem key={poste.slug}>
                    <article className="rounded-3xl border border-gray-100 bg-white p-6 sm:p-8 shadow-sm transition-shadow duration-300 hover:shadow-xl">
                      <h3 className="text-2xl font-bold text-gray-900 mb-4">{poste.titre}</h3>
                      <InfosPoste poste={poste} className="mb-5" />
                      <p className="text-gray-600 leading-relaxed mb-6">{poste.resume}</p>
                      {poste.dateLimite && (
                        <p className="flex items-center gap-2 text-sm text-gray-500 mb-6">
                          <CalendarClock size={16} className="text-neo shrink-0" aria-hidden="true" />
                          Date limite pour postuler : {formaterDateLimite(poste.dateLimite)}
                        </p>
                      )}
                      <Button to={`/carrieres/${poste.slug}`} className="w-full sm:w-auto">
                        Voir le poste
                        <span className="sr-only"> : {poste.titre}</span>
                        <ArrowRight size={18} className="ml-2" aria-hidden="true" />
                      </Button>
                    </article>
                  </StaggerItem>
                ))}
              </Stagger>
            </>
          )}
        </div>
      </Section>
    </>
  );
};

export default Carrieres;
