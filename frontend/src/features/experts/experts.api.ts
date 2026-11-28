// Partie 6 · Client HTTP : experts (CV)
import type { DonneesExpert, Expert } from '@domain/entities';
import { nettoyerNomFichier } from '@domain/utils/dossier';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';

const json = (method: string, d: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
export const listerExperts = () => fetch('/api/experts').then((r) => lireJson<Expert[]>(r));
export const creerExpert = (d: DonneesExpert) => fetch('/api/experts', json('POST', d)).then((r) => lireJson<Expert>(r));
export const majExpert = (id: number, d: DonneesExpert) => fetch(`/api/experts/${id}`, json('PUT', d)).then((r) => lireJson<Expert>(r));
export const supprimerExpert = (id: number) => fetch(`/api/experts/${id}`, { method: 'DELETE' }).then((r) => lireJson<void>(r));
export const telechargerCv = (e: Expert) => telechargerFichier(`/api/experts/${e.id}/cv`, `CV_${nettoyerNomFichier(e.nomComplet)}.pdf`);

// Partie 9 · Fichiers joints de l'expert : CV d'origine (PDF) et diplôme (PDF ou image)
export function envoyerFichierExpert(id: number, type: 'cv' | 'diplome', fichier: File): Promise<Expert> {
  const d = new FormData();
  d.append('fichier', fichier);
  return fetch(`/api/experts/${id}/fichiers/${type}`, { method: 'POST', body: d }).then((r) => lireJson<Expert>(r));
}
export const retirerFichierExpert = (id: number, type: 'cv' | 'diplome') =>
  fetch(`/api/experts/${id}/fichiers/${type}`, { method: 'DELETE' }).then((r) => lireJson<Expert>(r));
export const telechargerFichierExpert = (e: Expert, type: 'cv' | 'diplome') =>
  telechargerFichier(`/api/experts/${e.id}/fichiers/${type}`, `${type === 'cv' ? 'CV_origine' : 'Diplome'}_${nettoyerNomFichier(e.nomComplet)}`);
