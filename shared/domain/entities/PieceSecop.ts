// Partie 7.1 — Pièces administratives SECOP exigées des soumissionnaires
export const TYPES_PIECE = ['ASF', 'CNSS', 'ANPE', 'ATT_SOU'] as const;
export type TypePiece = (typeof TYPES_PIECE)[number];

/** Libellés affichés (à aligner sur la nomenclature officielle SECOP / ARCOP). */
export const LIBELLES_PIECE: Record<TypePiece, string> = {
  ASF: 'Attestation de situation fiscale (ASF)',
  CNSS: 'Attestation de la CNSS',
  ANPE: "Attestation de l'ANPE",
  ATT_SOU: 'Attestation de soumission (ATT_SOU)',
};

export type StatutPiece = 'VALIDE' | 'EXPIRE_BIENTOT' | 'EXPIREE';

export interface EntrepriseResume {
  id: number;
  raisonSociale: string;
  ifu: string;
  rccm: string | null;
  regimeImposition: string;
  statutJeunePme: boolean;
}

/** Partie 5 du manuel — Fiche complète de l'entreprise (paramètres). */
export interface EntrepriseDetail extends EntrepriseResume {
  adresse: string | null;
  telephone: string | null;
  email: string | null;
  banqueCaution: string | null;
  qualiteSignataire: string | null;
  /** Partie 5 · Logo importé dans « Mon entreprise » (en-tête de la lettre, page de garde) */
  aUnLogo?: boolean;
}

export interface PieceSecopVue {
  id: number;
  entrepriseId: number;
  typePiece: TypePiece;
  numeroAttestation: string | null;
  dateDelivrance: string | null;
  dateExpiration: string; // AAAA-MM-JJ
  aUnFichier: boolean;
  statut: StatutPiece;
  joursRestants: number;
}
