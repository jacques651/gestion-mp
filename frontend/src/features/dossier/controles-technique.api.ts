// Lot 6 · API des fiches techniques par fourniture et du personnel exigé par le DAO
import type { FicheTechnique, PosteExige } from '@domain/entities';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';

const json = (method: string, d: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
const base = (m: number) => `/api/marches/${m}`;

export const listerFiches = (m: number) => fetch(`${base(m)}/fiches-techniques`).then((r) => lireJson<FicheTechnique[]>(r));
export const ajouterFournitures = (m: number, designations: string[]) => fetch(`${base(m)}/fiches-techniques`, json('POST', { designations })).then((r) => lireJson<FicheTechnique[]>(r));
export const reprendreDevis = (m: number) => fetch(`${base(m)}/fiches-techniques`, json('POST', { depuisDevis: true })).then((r) => lireJson<FicheTechnique[]>(r));
export const supprimerFourniture = (m: number, id: number) => fetch(`${base(m)}/fiches-techniques/${id}`, { method: 'DELETE' }).then((r) => lireJson<FicheTechnique[]>(r));
export function joindreFiche(m: number, id: number, fichier: File): Promise<FicheTechnique[]> {
  const d = new FormData();
  d.append('fichier', fichier);
  return fetch(`${base(m)}/fiches-techniques/${id}/fichier`, { method: 'POST', body: d }).then((r) => lireJson<FicheTechnique[]>(r));
}
export const voirFiche = (m: number, f: FicheTechnique) => telechargerFichier(`${base(m)}/fiches-techniques/${f.id}/fichier`, f.nomOrigine ?? `fiche-${f.id}.pdf`);

export const listerPostes = (m: number) => fetch(`${base(m)}/personnel-exige`).then((r) => lireJson<PosteExige[]>(r));
export const ajouterPoste = (m: number, poste: string, qualification: string) => fetch(`${base(m)}/personnel-exige`, json('POST', { poste, qualification })).then((r) => lireJson<PosteExige[]>(r));
export const affecterExpert = (m: number, id: number, expertId: number | null) => fetch(`${base(m)}/personnel-exige/${id}`, json('PUT', { expertId })).then((r) => lireJson<PosteExige[]>(r));
export const supprimerPoste = (m: number, id: number) => fetch(`${base(m)}/personnel-exige/${id}`, { method: 'DELETE' }).then((r) => lireJson<PosteExige[]>(r));
