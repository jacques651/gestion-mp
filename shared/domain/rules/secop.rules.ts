// Partie 7.2 — Validité des pièces SECOP et complétude du dossier administratif
import { PIECES_EXIGEES, type StatutPiece, type TypePiece } from '@domain/entities/PieceSecop';

/** Délai d'alerte avant expiration (jours). */
export const SEUIL_ALERTE_EXPIRATION_JOURS = 30;

const JOUR_MS = 86_400_000;

/** Nombre de jours entiers entre deux dates AAAA-MM-JJ (positif si `fin` est après `debut`). */
export function joursEntre(debut: string, fin: string): number {
  return Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${debut}T00:00:00Z`)) / JOUR_MS);
}

/**
 * Statut d'une pièce à une date donnée :
 * - EXPIREE si la date d'expiration est dépassée (une pièce reste valable le jour même de son expiration) ;
 * - EXPIRE_BIENTOT si elle expire dans le délai d'alerte ;
 * - VALIDE sinon.
 */
export function calculerStatutPiece(
  dateExpiration: string,
  aujourdhui: string,
  seuilJours = SEUIL_ALERTE_EXPIRATION_JOURS
): { statut: StatutPiece; joursRestants: number } {
  const joursRestants = joursEntre(aujourdhui, dateExpiration);
  if (!Number.isFinite(joursRestants)) return { statut: 'EXPIREE', joursRestants: 0 };
  if (joursRestants < 0) return { statut: 'EXPIREE', joursRestants };
  if (joursRestants <= seuilJours) return { statut: 'EXPIRE_BIENTOT', joursRestants };
  return { statut: 'VALIDE', joursRestants };
}

/**
 * Complétude du dossier à une date de référence (ex. date limite de dépôt) :
 * pour chaque type exigé, au moins une pièce non expirée à cette date.
 */
export function verifierDossierComplet(
  pieces: { typePiece: TypePiece; dateExpiration: string }[],
  dateReference: string
): { complet: boolean; manquantes: TypePiece[] } {
  const manquantes = PIECES_EXIGEES.filter(
    (type) => !pieces.some((p) => p.typePiece === type && joursEntre(dateReference, p.dateExpiration) >= 0)
  );
  return { complet: manquantes.length === 0, manquantes };
}

/** Date du jour au format AAAA-MM-JJ (fuseau du Burkina Faso = UTC). */
export function aujourdhuiISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Résultat détaillé de la vérification d'un dossier pour un marché. */
export interface VerificationDossier {
  complet: boolean;
  /** Types pour lesquels aucune pièce n'est enregistrée. */
  piecesManquantes: TypePiece[];
  /** Types enregistrés mais dont aucune pièce n'est valable à la date limite de dépôt. */
  piecesExpirees: TypePiece[];
}

/**
 * Partie 7.3 — Vérifie le dossier administratif à la date limite de dépôt d'un marché
 * (et non à la date du jour) : une pièce compte si elle expire ce jour-là ou après.
 */
export function verifierDossier(
  pieces: { typePiece: TypePiece; dateExpiration: string }[],
  dateLimiteDepot: string
): VerificationDossier {
  const piecesManquantes: TypePiece[] = [];
  const piecesExpirees: TypePiece[] = [];
  for (const type of PIECES_EXIGEES) {
    const duType = pieces.filter((p) => p.typePiece === type);
    if (duType.length === 0) piecesManquantes.push(type);
    else if (!duType.some((p) => joursEntre(dateLimiteDepot, p.dateExpiration) >= 0)) piecesExpirees.push(type);
  }
  return { complet: !piecesManquantes.length && !piecesExpirees.length, piecesManquantes, piecesExpirees };
}
