// Partie 10 · Client HTTP : page de garde d'un marché
import type { MentionPageDeGarde, PageDeGarde } from '@domain/entities';
import { nettoyerNomFichier } from '@domain/utils/dossier';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';

export const lirePageDeGarde = (marcheId: number) => fetch(`/api/marches/${marcheId}/page-de-garde`).then((r) => lireJson<PageDeGarde>(r));
export const enregistrerPageDeGarde = (marcheId: number, p: Omit<PageDeGarde, 'marcheId'>) =>
  fetch(`/api/marches/${marcheId}/page-de-garde`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) })
    .then((r) => lireJson<PageDeGarde>(r));
export const telechargerPageDeGarde = (marcheId: number, numeroDao: string, mention: MentionPageDeGarde) =>
  telechargerFichier(`/api/marches/${marcheId}/page-de-garde/pdf?mention=${encodeURIComponent(mention)}`,
    `page-de-garde-${nettoyerNomFichier(mention)}-${nettoyerNomFichier(numeroDao)}.pdf`);
