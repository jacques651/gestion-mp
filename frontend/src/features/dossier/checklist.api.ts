// Étape 1 · Client HTTP : checklist du dossier et complétude des marchés
import type { ChecklistDossier, CompletudeMarche } from '@domain/rules/dossier.rules';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';

export const getChecklist = (marcheId: number) => fetch(`/api/marches/${marcheId}/checklist`).then((r) => lireJson<ChecklistDossier>(r));
export const getCompletudes = () => fetch('/api/dossiers/completude').then((r) => lireJson<CompletudeMarche[]>(r));
export const marquerPiece = (marcheId: number, code: string, statut: 'NEANT' | 'NON_EXIGEE') =>
  fetch(`/api/marches/${marcheId}/checklist/${code}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ statut }) })
    .then((r) => lireJson<ChecklistDossier>(r));
/** Lot 6 · Passer outre une pièce incomplète (motif obligatoire ; l'avertissement reste affiché). */
export const passerOutre = (marcheId: number, code: string, motif: string) =>
  fetch(`/api/marches/${marcheId}/checklist/${code}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ statut: 'DEROGATION', motif }) })
    .then((r) => lireJson<ChecklistDossier>(r));
export const annulerPiece = (marcheId: number, code: string) =>
  fetch(`/api/marches/${marcheId}/checklist/${code}`, { method: 'DELETE' }).then((r) => lireJson<ChecklistDossier>(r));
export function joindrePiece(marcheId: number, code: string, fichier: File, dateExpiration?: string): Promise<ChecklistDossier> {
  const d = new FormData();
  if (dateExpiration) d.append('dateExpiration', dateExpiration);
  d.append('fichier', fichier);
  return fetch(`/api/marches/${marcheId}/checklist/${code}/fichier`, { method: 'POST', body: d }).then((r) => lireJson<ChecklistDossier>(r));
}
export const telechargerPiece = (marcheId: number, code: string, nom: string) => telechargerFichier(`/api/marches/${marcheId}/checklist/${code}/fichier`, nom);
