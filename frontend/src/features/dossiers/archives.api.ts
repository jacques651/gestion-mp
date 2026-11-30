// Archives · Client HTTP : versions enregistrées des dossiers montés et DAO d'origine
import type { ArchiveDossier } from '@domain/entities';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';

export const listerArchives = (marcheId?: number) => fetch(marcheId ? `/api/marches/${marcheId}/archives` : '/api/archives').then((r) => lireJson<ArchiveDossier[]>(r));
export const archiverDossier = (marcheId: number, libelle: string, lieu?: string) =>
  fetch(`/api/marches/${marcheId}/archives`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ libelle, lieu }) }).then((r) => lireJson<ArchiveDossier>(r));
export const telechargerArchive = (a: ArchiveDossier) => telechargerFichier(`/api/archives/${a.id}/fichier`, `dossier_v${a.version}.zip`);
export const supprimerArchive = (id: number) => fetch(`/api/archives/${id}`, { method: 'DELETE' }).then((r) => lireJson<void>(r));
export function joindreDao(marcheId: number, fichier: File): Promise<{ daoNomOrigine: string }> {
  const d = new FormData();
  d.append('fichier', fichier);
  return fetch(`/api/marches/${marcheId}/dao`, { method: 'POST', body: d }).then((r) => lireJson<{ daoNomOrigine: string }>(r));
}
export const telechargerDao = (marcheId: number, nom: string) => telechargerFichier(`/api/marches/${marcheId}/dao`, nom);
