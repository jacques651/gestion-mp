// Partie 7 — Client HTTP : entreprises et pièces SECOP
import type { EntrepriseResume, PieceSecopVue } from '@domain/entities';

import { lireJson as lire } from '@frontend/lib/http';

export const listerEntreprises = () => fetch('/api/entreprises').then((r) => lire<EntrepriseResume[]>(r));

export const listerPieces = (entrepriseId: number) =>
  fetch(`/api/entreprises/${entrepriseId}/pieces`).then((r) => lire<PieceSecopVue[]>(r));

export function ajouterPiece(
  entrepriseId: number,
  p: { typePiece: string; numeroAttestation: string; dateDelivrance: string; dateExpiration: string },
  fichier: File | null
) {
  const donnees = new FormData();
  Object.entries(p).forEach(([k, v]) => donnees.append(k, v));
  if (fichier) donnees.append('fichier', fichier);
  return fetch(`/api/entreprises/${entrepriseId}/pieces`, { method: 'POST', body: donnees }).then((r) => lire<PieceSecopVue>(r));
}

export const supprimerPiece = (id: number) => fetch(`/api/pieces/${id}`, { method: 'DELETE' }).then((r) => lire<void>(r));

export const urlFichierPiece = (id: number) => `/api/pieces/${id}/fichier`;
