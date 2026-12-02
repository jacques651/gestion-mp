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
const SPECIFIQUES_TRAVAUX = ['METHODOLOGIE', 'ORGANISATION_TRAVAUX', 'METHODOLOGIE_ESSS', 'MOBILISATION', 'PLANNING', 'MATERIEL', 'MATERIEL_JUSTIFICATIFS', 'CERTIFICAT_VISITE', 'PLANS'];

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

/** Provenance d'une pièce : générée par l'application, tirée du dossier SECOP, ou à joindre (scan d'un tiers). */
export type OriginePiece = 'GENEREE' | 'SECOP' | 'A_JOINDRE';
export const LIBELLES_ORIGINE: Record<OriginePiece, string> = { GENEREE: 'Générée', SECOP: 'Dossier SECOP', A_JOINDRE: 'À joindre' };

/** Pièce du schéma « Créer un nouveau projet », dans l'ordre du dossier. `condition` : exigée seulement dans ce cas. */
export interface PieceSchema { code: string; libelle: string; origine: OriginePiece; aide: string; condition?: string }

/** Schéma des deux offres (ordre du dossier papier). Le code sert à savoir si la pièce est exigée (pieceExigee). */
export const SCHEMA_OFFRES: { technique: PieceSchema[]; financiere: PieceSchema[] } = {
  technique: [
    { code: 'RECU_ACHAT', libelle: 'Reçu d’achat de dossier', origine: 'A_JOINDRE', aide: 'Reçu remis par l’autorité contractante à l’achat du DAO : scan à joindre.' },
    { code: 'PRESENTATION', libelle: 'Présentation de l’entreprise', origine: 'GENEREE', aide: 'Rédigée à partir de « Fiche de l’entreprise », du personnel, du matériel et des références.' },
    { code: 'FORM_RENSEIGNEMENTS', libelle: 'Formulaire d’identification de l’entreprise', origine: 'GENEREE', aide: 'Rempli avec les renseignements saisis dans « Fiche de l’entreprise ».' },
    { code: 'ACCORD_GROUPEMENT', libelle: 'Accord de groupement', origine: 'GENEREE', aide: 'Généré par le module Groupements quand vous soumissionnez à plusieurs.', condition: 'si groupement' },
    { code: 'GARANTIE', libelle: 'Garantie de soumission', origine: 'A_JOINDRE', aide: 'Caution bancaire (scan à joindre) ou déclaration de garantie générée.' },
    { code: 'LETTRE_SOUMISSION', libelle: 'Lettre de soumission', origine: 'GENEREE', aide: 'Générée avec le montant de l’offre en chiffres et en lettres.' },
    { code: 'PROCURATION', libelle: 'Procuration écrite', origine: 'GENEREE', aide: 'Générée si un mandataire signe à la place du gérant (« Fiche de l’entreprise »).', condition: 'si un mandataire signe' },
    { code: 'SECOP', libelle: 'Pièces administratives', origine: 'SECOP', aide: 'Attestations (CNSS, impôts, AJT…) reprises du Dossier administratif, contrôlées à la date limite.' },
    { code: 'ENGAGEMENT_DEONTOLOGIE', libelle: 'Engagement à respecter le code d’éthique', origine: 'GENEREE', aide: 'Lettre d’engagement générée au nom du signataire.' },
    { code: 'FICHES_TECHNIQUES', libelle: 'Fiches techniques', origine: 'A_JOINDRE', aide: 'Documentation des produits proposés, fournie par le fabricant ou le fournisseur.' },
    { code: 'AUTORISATION_FABRICANT', libelle: 'Autorisation de fabricant', origine: 'A_JOINDRE', aide: 'Lettre du fabricant vous autorisant à vendre ses produits.' },
    { code: 'PLANNING', libelle: 'Planning d’exécution', origine: 'GENEREE', aide: 'Diagramme calé sur le délai d’exécution et les chapitres du devis.' },
    { code: 'METHODOLOGIE', libelle: 'Méthodologie', origine: 'GENEREE', aide: 'Une section par chapitre du devis ; remplaçable par votre propre document.' },
    { code: 'MATERIEL', libelle: 'Matériels', origine: 'GENEREE', aide: 'Tableau du matériel exigé, rempli depuis votre parc, avec justificatifs.' },
    { code: 'PERSONNEL', libelle: 'Personnel', origine: 'GENEREE', aide: 'Liste et CV des experts enregistrés dans « Experts (CV) », avec diplômes.' },
    { code: 'REFERENCES', libelle: 'Marchés similaires', origine: 'GENEREE', aide: 'Tableau des marchés déjà exécutés, saisis dans « Marchés similaires ».' },
  ],
  financiere: [
    { code: 'DETERMINATION_PRIX', libelle: 'Détermination des prix', origine: 'GENEREE', aide: 'Base de chaque prix unitaire (mercuriale ou étude de marché).' },
    { code: 'PROFORMA', libelle: 'Facture pro forma', origine: 'GENEREE', aide: 'Facture établie depuis vos prix : HT, TVA, TTC et montant en lettres.' },
    { code: 'BPU', libelle: 'Bordereau des prix unitaires', origine: 'GENEREE', aide: 'Chaque prix unitaire en chiffres et en lettres.' },
    { code: 'DQE', libelle: 'Bordereau des prix / Devis', origine: 'GENEREE', aide: 'Devis quantitatif et estimatif par chapitre, avec sous-totaux.' },
    { code: 'LISTE_FOURNITURES', libelle: 'Liste des fournitures et calendrier de livraison', origine: 'GENEREE', aide: 'Articles à livrer et délai de livraison.' },
  ],
};

/** Présentation des procédures et natures pour les cartes de choix. */
export const AIDE_PROCEDURE: Record<TypeProcedure, { titre: string; aide: string }> = {
  ODS: { titre: 'Offre de services', aide: 'Prestations proposées par l’entreprise à la demande de l’administration.' },
  CR: { titre: 'Consultation restreinte', aide: 'Seules les entreprises invitées par l’autorité contractante peuvent répondre.' },
  AMI: { titre: 'Manifestation d’intérêt', aide: 'Vous présentez vos références et vos capacités, sans proposer de prix.' },
  DPX: { titre: 'Demande de prix', aide: 'Procédure simplifiée pour les marchés de faible montant.' },
  AO: { titre: 'Appel d’offres', aide: 'Procédure ouverte et formelle, pour les marchés importants.' },
  AUTRE: { titre: 'Autres (nommer)', aide: 'Entente directe, gré à gré… : donnez le nom de la procédure.' },
};
export const AIDE_NATURE: Record<TypeMarche, string> = {
  TRAVAUX: 'Construction, réhabilitation, aménagement : planning, méthodologie et matériel exigés.',
  FOURNITURES: 'Achat et livraison de biens : fiches techniques, pro forma et calendrier de livraison.',
  SERVICES: 'Prestations courantes : gardiennage, nettoyage, entretien, études…',
};

/** Pièce du schéma exigée pour ce projet ? (les pièces conditionnelles sont affichées comme « possibles ») */
export function pieceSchemaExigee(p: PieceSchema, c: Omit<ContexteProjet, 'groupement'>): boolean {
  if (p.code === 'ACCORD_GROUPEMENT') return true;
  return pieceExigee(p.code, { ...c, groupement: false });
}
