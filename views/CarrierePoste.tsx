import React from 'react';
import Link from 'next/link';
import Section from '../components/Section';
import FormulaireCandidature from '../components/carrieres/FormulaireCandidature';
import { InfosPoste } from './Carrieres';
import type { Poste } from '../data/postes';
import { formaterDateLimite } from '../lib/carrieres';
import { ArrowLeft, CalendarClock, Check } from 'lucide-react';

interface Props {
  poste: Poste;
  /** Postes ouverts, pour la liste « Poste visé » du formulaire. */
  postesOuverts: { slug: string; titre: string }[];
}

const CarrierePoste: React.FC<Props> = ({ poste, postesOuverts }) => {
  return (
    <>
      <div className="bg-gray-50 pt-32 pb-16">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto">
            <Link
              href="/carrieres"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-neo hover:text-neo-600 transition-colors mb-6 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-neo focus-visible:ring-offset-2"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Tous les postes
            </Link>
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">{poste.titre}</h1>
            <InfosPoste poste={poste} />
            {poste.dateLimite && (
              <p className="flex items-center gap-2 text-gray-600 mt-5">
                <CalendarClock size={18} className="text-neo shrink-0" aria-hidden="true" />
                Date limite pour postuler : <strong className="font-semibold text-gray-900">{formaterDateLimite(poste.dateLimite)}</strong>
              </p>
            )}
          </div>
        </div>
      </div>

      <Section noAnimation className="pt-12 md:pt-16 pb-12 md:pb-16">
        <div className="max-w-3xl mx-auto space-y-12">
          {poste.description.map((section) => (
            <section key={section.titre}>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">{section.titre}</h2>
              {section.paragraphes?.map((p) => (
                <p key={p} className="text-gray-600 text-lg leading-relaxed mb-4 last:mb-0">
                  {p}
                </p>
              ))}
              {section.puces && (
                <ul className="space-y-3">
                  {section.puces.map((puce) => (
                    <li key={puce} className="flex items-start gap-3 text-gray-700 leading-relaxed">
                      <span className="mt-1 w-5 h-5 rounded-full bg-neo/20 flex items-center justify-center shrink-0" aria-hidden="true">
                        <Check size={12} className="text-neo" />
                      </span>
                      {puce}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </Section>

      <section id="postuler" className="bg-white pb-20 md:pb-28 scroll-mt-28">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto bg-white rounded-3xl shadow-2xl border border-gray-100 p-6 sm:p-10">
            <FormulaireCandidature posteInitial={poste.slug} postes={postesOuverts} />
          </div>
        </div>
      </section>
    </>
  );
};

export default CarrierePoste;
