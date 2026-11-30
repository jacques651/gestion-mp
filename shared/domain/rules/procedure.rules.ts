// Type de procédure (ODS, CR, AMI, DPX, AO, autre) et nature du marché : chaque dossier est un projet
// dont la liste des pièces exigées dépend de ces deux paramètres.
import { typeMarche, type TypeMarche } from '@domain/rules/filtres-soumissions.rules';

export const TYPES_PROCEDURE = ['ODS', 'CR', 'AMI', 'DPX', 'AO', 'AUTRE'] as const;
export type TypeProcedure = (typeof TYPES_PROCEDURE)[number];
export const LIBELLES_PROCEDURE: Record<TypeProcedure, string> = {
  ODS: 'Offre de services (ODS)', CR: 'Consultation restreinte (CR)', AMI: 'Manifestation d’intérêt (AMI)',
  DPX: 'Demande de prix (DPX)', AO: 'Appel d’offres (AO)', AUTRE: 'Autre procédure',
};

export const NATURES_MARCHE: TypeMarche[] = ['TRAVAUX', 'FOURNITURES', 'SERVICES'];
export const LIBELLES_NATURE: Record<TypeMarche, string> = { TRAVAUX: 'Travaux', FOURNITURES: 'Fournitures', SERVICES: 'Services' };

/** Type de procédure déduit du numéro ou de l'objet du DAO (« DPX N°2026-004 », « AAO », « AMI »…), null si inconnu. */
export function detecterProcedure(texte: string): TypeProcedure | null {
  const t = texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  if (/\bAMI\b|MANIFESTATION D.?INTERET/.test(t)) return 'AMI';
  if (/\bDPX\b|DEMANDE DE PRIX/.test(t)) return 'DPX';
  if (/\bCR\b|CONSULTATION RESTREINTE/.test(t)) return 'CR';
  if (/\bODS\b|OFFRE DE SERVICES?/.test(t)) return 'ODS';
  if (/\b(AO|AAO|AOO|AOR|AON|AOI|DAO)\b|APPEL D.?OFFRES?/.test(t)) return 'AO';
  return null;
}

/** Libellé affiché : « Demande de prix (DPX) », ou le nom saisi pour « Autre ». */
export function libelleProcedure(type: string | null | undefined, autre?: string | null): string {
  if (!type) return 'Non précisé';
  if (type === 'AUTRE') return autre?.trim() || LIBELLES_PROCEDURE.AUTRE;
  return LIBELLES_PROCEDURE[type as TypeProcedure] ?? type;
}

/** Nature effective : celle choisie, sinon déduite de l'objet du marché. */
export function natureEffective(nature: string | null | undefined, objet: string): TypeMarche {
  return (NATURES_MARCHE as string[]).includes(nature ?? '') ? (nature as TypeMarche) : typeMarche(objet);
}

/** Contexte du projet qui détermine les pièces exigées. */
export interface ContexteProjet { procedure: TypeProcedure | null; nature: TypeMarche; groupement: boolean }

const FINANCIERES = ['GARDE_FINANCIERE', 'DQE', 'BPU', 'DETERMINATION_PRIX', 'PROFORMA', 'LISTE_FOURNITURES'];
const SPECIFIQUES_FOURNITURES = ['FICHES_TECHNIQUES', 'AUTORISATION_FABRICANT', 'PROFORMA', 'LISTE_FOURNITURES'];
const SPECIFIQUES_TRAVAUX = ['METHODOLOGIE', 'PLANNING', 'MATERIEL', 'MATERIEL_JUSTIFICATIFS', 'CERTIFICAT_VISITE', 'PLANS'];

/**
 * Règle par défaut (à affiner quand une règle officielle sera fournie) :
 * AMI : pas d'offre financière, de garantie, de matériel ni de planning ;
 * fournitures : fiches techniques, autorisation de fabricant, pro forma et liste des fournitures, sans méthodologie ni matériel de chantier ;
 * travaux et services : sans les pièces propres aux fournitures (services : sans plans ni visite de site) ;
 * accord de groupement : seulement si le marché est soumis en groupement.
 */
export function pieceExigee(code: string, c: ContexteProjet): boolean {
  if (code === 'ACCORD_GROUPEMENT') return c.groupement;
  if (c.procedure === 'AMI' && (FINANCIERES.includes(code) || ['GARANTIE', 'MATERIEL', 'MATERIEL_JUSTIFICATIFS', 'PLANNING', 'FICHES_TECHNIQUES', 'AUTORISATION_FABRICANT', 'CERTIFICAT_VISITE', 'PLANS'].includes(code))) return false;
  if (c.nature === 'FOURNITURES') return !SPECIFIQUES_TRAVAUX.includes(code);
  if (SPECIFIQUES_FOURNITURES.includes(code)) return false;
  if (c.nature === 'SERVICES' && ['CERTIFICAT_VISITE', 'PLANS'].includes(code)) return false;
  return true;
}
