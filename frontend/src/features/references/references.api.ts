// Partie 8 et 10 · Client HTTP : marchés similaires, matériel et justificatifs
import type { DonneesMarcheSimilaire, DonneesMateriel, LigneMaterielPropose, MarcheSimilaire, Materiel, MaterielExige, TypeJustificatif } from '@domain/entities';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';

const json = (method: string, d: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });

export const listerSimilaires = () => fetch('/api/marches-similaires').then((r) => lireJson<MarcheSimilaire[]>(r));
export const creerSimilaire = (d: DonneesMarcheSimilaire) => fetch('/api/marches-similaires', json('POST', d)).then((r) => lireJson<MarcheSimilaire>(r));
export const majSimilaire = (id: number, d: DonneesMarcheSimilaire) => fetch(`/api/marches-similaires/${id}`, json('PUT', d)).then((r) => lireJson<MarcheSimilaire>(r));
export const supprimerSimilaire = (id: number) => fetch(`/api/marches-similaires/${id}`, { method: 'DELETE' }).then((r) => lireJson<void>(r));

export const listerMateriels = () => fetch('/api/materiels').then((r) => lireJson<Materiel[]>(r));
export const creerMateriel = (d: DonneesMateriel) => fetch('/api/materiels', json('POST', d)).then((r) => lireJson<Materiel>(r));
export const majMateriel = (id: number, d: DonneesMateriel) => fetch(`/api/materiels/${id}`, json('PUT', d)).then((r) => lireJson<Materiel>(r));
export const supprimerMateriel = (id: number) => fetch(`/api/materiels/${id}`, { method: 'DELETE' }).then((r) => lireJson<void>(r));

export function envoyerJustificatif(id: number, type: TypeJustificatif, fichier: File): Promise<Materiel> {
  const d = new FormData();
  d.append('type', type);
  d.append('fichier', fichier);
  return fetch(`/api/materiels/${id}/justificatifs`, { method: 'POST', body: d }).then((r) => lireJson<Materiel>(r));
}
export const retirerJustificatif = (id: number, type: TypeJustificatif) =>
  fetch(`/api/materiels/${id}/justificatifs/${type}`, { method: 'DELETE' }).then((r) => lireJson<Materiel>(r));
export const telechargerJustificatif = (id: number, type: TypeJustificatif, nom: string) => telechargerFichier(`/api/materiels/${id}/justificatifs/${type}`, nom);

export const tableauMateriel = (marcheId: number) =>
  fetch(`/api/marches/${marcheId}/materiel`).then((r) => lireJson<{ exige: MaterielExige[]; lignes: LigneMaterielPropose[] }>(r));
export const enregistrerMaterielExige = (marcheId: number, exige: MaterielExige[]) =>
  fetch(`/api/marches/${marcheId}/materiel`, json('PUT', { exige })).then((r) => lireJson<{ exige: MaterielExige[]; lignes: LigneMaterielPropose[] }>(r));
