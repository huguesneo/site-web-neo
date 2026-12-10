'use client';
import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { LOGO_URL, NAV_LINKS } from '../constants';
import { MapPin, Phone, Mail, Instagram, Facebook } from 'lucide-react';
import { PAGES_PILIERS } from '../data/pagesPiliers';

const FOOTER_SERVICES = [
  { label: 'Programme de 15 semaines', path: '/programme' },
  { label: 'Naturopathe à Brossard', path: '/naturopathe-brossard' },
  { label: 'Naturopathe Rive-Sud', path: '/naturopathe-rive-sud' },
  { label: 'Naturopathe pour Montréal', path: '/naturopathe-montreal' },
  { label: 'Naturopathe en ligne', path: '/naturopathe-en-ligne' },
];

const Footer: React.FC = () => {
  return (
    <footer className="bg-gray-900 text-white pt-20 pb-10">
      <div className="container mx-auto px-4 md:px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-12 mb-16">

          {/* Brand */}
          <div className="space-y-6">
            <Image src={LOGO_URL} alt="NEO Performance" width={40} height={40} className="h-10 w-auto brightness-0 invert" />
            <p className="text-gray-400 text-sm leading-relaxed max-w-xs">
              Clinique d'optimisation métabolique. Nous redéfinissons la santé métabolique par une approche scientifique et humaine.
            </p>
            <div className="flex gap-4">
              <a href="https://www.instagram.com/neoperformance/" target="_blank" rel="noopener noreferrer" aria-label="Suivez-nous sur Instagram" className="text-gray-400 hover:text-neo transition-colors">
                <Instagram size={20} />
              </a>
              <a href="https://www.facebook.com/neoperformance1" target="_blank" rel="noopener noreferrer" aria-label="Suivez-nous sur Facebook" className="text-gray-400 hover:text-neo transition-colors">
                <Facebook size={20} />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-lg font-bold mb-6">Navigation</h3>
            <ul className="space-y-4">
              {NAV_LINKS.map(link => (
                <li key={link.path}>
                  <Link href={link.path} className="text-gray-400 hover:text-neo transition-colors text-sm">
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/consultation" className="text-neo hover:text-white transition-colors text-sm font-semibold">
                  Consultation Gratuite
                </Link>
              </li>
            </ul>
          </div>

          {/* Services : pages programme et naturopathe par région */}
          <div>
            <h3 className="text-lg font-bold mb-6">Nos services</h3>
            <ul className="space-y-4">
              {FOOTER_SERVICES.map((link) => (
                <li key={link.path}>
                  <Link href={link.path} className="text-gray-400 hover:text-neo transition-colors text-sm">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
            <h3 className="text-lg font-bold mt-10 mb-6">Guides</h3>
            <ul className="space-y-4">
              {PAGES_PILIERS.map((p) => (
                <li key={p.path}>
                  <Link href={p.path} className="text-gray-400 hover:text-neo transition-colors text-sm">
                    {p.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-lg font-bold mb-6">Nous Joindre</h3>
            <ul className="space-y-4 text-gray-400 text-sm">
              <li className="flex items-start gap-3">
                <MapPin size={18} className="mt-1 text-neo shrink-0" />
                <span>7005 Bd Taschereau, Suite 350<br/>Brossard, QC J4Z 1A7</span>
              </li>
              <li className="flex items-center gap-3">
                <Phone size={18} className="text-neo shrink-0" />
                <span>+1 (450) 486-4006</span>
              </li>
              <li className="flex items-center gap-3">
                <Mail size={18} className="text-neo shrink-0" />
                <span>info@neoperformance.ca</span>
              </li>
            </ul>
          </div>

          {/* Legal / Hours */}
          <div>
            <h3 className="text-lg font-bold mb-6">Heures d'ouverture</h3>
            <ul className="space-y-2 text-gray-400 text-sm">
              <li className="flex justify-between"><span>Lundi - Jeudi</span> <span>8h00 - 17h00</span></li>
              <li className="flex justify-between"><span>Vendredi</span> <span>8h00 - 12h00</span></li>
              <li className="flex justify-between"><span>Samedi</span> <span>Fermé</span></li>
              <li className="flex justify-between"><span>Dimanche</span> <span>Fermé</span></li>
            </ul>
            <div className="mt-8 pt-8 border-t border-gray-800 text-xs text-gray-500">
              <p>Reçus d'assurance disponibles.</p>
            </div>
          </div>
        </div>

        <div className="border-t border-gray-800 pt-8 flex flex-col gap-6 text-xs text-gray-500">
          <p className="leading-relaxed max-w-4xl">
            Le contenu de ce site est fourni à titre informatif seulement et ne constitue
            pas un avis médical. Il ne remplace pas une consultation avec un professionnel
            de la santé qualifié. La naturopathie n'est pas une profession réglementée par
            un ordre professionnel au Québec. Consultez toujours un médecin avant de
            modifier ou d'interrompre un traitement médical prescrit.
          </p>
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <p>&copy; {new Date().getFullYear()} NEO Performance. Tous droits réservés.</p>
            <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
              <Link href="/carrieres" className="hover:text-white">Carrières</Link>
              <Link href="/politique-de-confidentialite" className="hover:text-white">Politique de confidentialité</Link>
              <Link href="/conditions-dutilisation" className="hover:text-white">Conditions d'utilisation</Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
