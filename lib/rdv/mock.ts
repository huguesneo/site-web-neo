/*
  Réponses simulées de rdv-public, rdv-confirmer et rdv-deplacer, pour les
  captures et le développement local (NEXT_PUBLIC_RDV_MOCK=1). Ne jamais
  définir cette variable sur Netlify.

  Codes de démonstration (8 caractères, comme les vrais) :
    - Attente1 : rencontre à confirmer
    - Confirm1 : déjà confirmée
    - Deplace1 : clic sur « déplacer » sans nouvelle heure choisie
    - Inactif1 : passée ou annulée (tout code inconnu donne le même écran)
    - Erreur01 : serveur injoignable
    - SansNom1 : à confirmer, sans prénom ni closer

  « Déplacer » redirige vers /consultation, faute de vrai lien GHL.
*/
import { ErreurRdv, RdvInactif, type RdvPublic } from './api';

function dans(jours: number, heure: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  d.setHours(heure, minute, 0, 0);
  return d.toISOString();
}

const RDVS: Record<string, RdvPublic> = {
  Attente1: { statut: 'en_attente', prenom: 'Julie', date: dans(2, 14), closer_prenom: 'Thibault', lien_deplacement: '/consultation' },
  Confirm1: { statut: 'confirme', prenom: 'Julie', date: dans(2, 14), closer_prenom: 'Thibault', lien_deplacement: '/consultation' },
  Deplace1: { statut: 'deplace', prenom: 'Julie', date: dans(2, 14, 30), closer_prenom: 'Thibault', lien_deplacement: '/consultation' },
  SansNom1: { statut: 'en_attente', prenom: null, date: dans(3, 10), closer_prenom: null, lien_deplacement: '/consultation' },
};

const attendre = () => new Promise((r) => setTimeout(r, 500));

function trouver(code: string): RdvPublic {
  if (code === 'Erreur01') throw new ErreurRdv('simulation');
  const rdv = RDVS[code];
  if (!rdv) throw new RdvInactif();
  return rdv;
}

export async function lireRdv(code: string): Promise<RdvPublic> {
  await attendre();
  return { ...trouver(code) };
}

export async function confirmerRdv(code: string): Promise<void> {
  await attendre();
  trouver(code).statut = 'confirme';
}

export async function deplacerRdv(code: string): Promise<string> {
  await attendre();
  const rdv = trouver(code);
  if (rdv.statut !== 'confirme') rdv.statut = 'deplace';
  return rdv.lien_deplacement ?? '/consultation';
}
