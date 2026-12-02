// Partie 7.1 — Pièces administratives SECOP exigées des soumissionnaires
// DAO type (IC 9.1) : ASF, situation cotisante (CNSS), AJE, direction du travail, RCCM, non-faillite ; ANPE et ATT_SOU restent enregistrables
export const TYPES_PIECE = ['ASF', 'CNSS', 'AJE', 'DRTSS', 'RCCM', 'CNF', 'ANPE', 'ATT_SOU'] as const;
export type TypePiece = (typeof TYPES_PIECE)[number];
/** Pièces administratives exigées par le DAO type, dans l'ordre de l'IC 9.1 */
export const PIECES_EXIGEES: readonly TypePiece[] = ['ASF', 'CNSS', 'AJE', 'DRTSS', 'RCCM', 'CNF'];

/** Libellés affichés (à aligner sur la nomenclature officielle SECOP / ARCOP). */
export const LIBELLES_PIECE: Record<TypePiece, string> = {
  ASF: 'Attestation de situation fiscale (ASF)',
  CNSS: 'Attestation de situation cotisante (CNSS)',
  AJE: 'Attestation de non-engagement de l’Agence judiciaire de l’État (AJE)',
  DRTSS: 'Attestation de la direction chargée de la réglementation du travail et des lois sociales',
  RCCM: 'Attestation d’inscription au registre du commerce et du crédit mobilier (RCCM)',
  CNF: 'Certificat de non-faillite, de redressement et de liquidation judiciaires',
  ANPE: "Attestation de l'ANPE",
  ATT_SOU: 'Attestation de soumission (ATT_SOU)',
};

export type StatutPiece = 'VALIDE' | 'EXPIRE_BIENTOT' | 'EXPIREE';

export interface EntrepriseResume {
  id: number;
  raisonSociale: string;
  /** Null tant que l'IFU n'est pas saisi dans « Fiche de l’entreprise » (inscription simplifiée). */
  ifu: string | null;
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
  /** Partie 4 · Texte d'en-tête personnalisé (slogan, agréments, coordonnées), sous le logo. */
  enteteTexte?: string | null;
  /** Étape 3 · Renseignements sur la société (formulaire), signataire, comptes bancaires (pied de page). */
  anneeEnregistrement?: number | null;
  categorie?: string | null;
  promoteurNom?: string | null;
  promoteurSexe?: string | null;
  signataireNom?: string | null;
  comptesBancaires?: string | null;
  /** Procuration · signataire de l'offre autre que le gérant (vide : pas de procuration) */
  mandataireNom?: string | null;
  mandataireQualite?: string | null;
  /** Fiche entreprise complète : forme juridique, capital, CNSS, 2e téléphone, site web, boîte postale, domaines d'activité */
  formeJuridique?: string | null;
  capitalSocial?: string | null;
  numeroCnss?: string | null;
  telephone2?: string | null;
  siteWeb?: string | null;
  boitePostale?: string | null;
  domainesActivite?: string | null;
  /** Partie 5 · Logo importé dans « Fiche de l’entreprise » (en-tête de la lettre, page de garde) */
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
