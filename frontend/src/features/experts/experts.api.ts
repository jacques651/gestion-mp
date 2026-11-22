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
