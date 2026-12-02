// Étape 1 (checklist du dossier) · Pièces attendues d'un dossier de soumission et statut calculé en continu
// Structure tirée des dossiers AGRIDI : pages de garde, pièces administratives, garanties, formulaires,
// personnel, matériel, pièces de l'entreprise, pièces externes, offre financière.
import { LIBELLES_PIECE, PIECES_EXIGEES, type TypePiece } from '@domain/entities/PieceSecop';
import { pieceExigee, type ContexteProjet } from '@domain/rules/procedure.rules';
import { DELAI_COURT_JOURS } from '@domain/utils/planning';

export type PartieDossier = 'GARDE' | 'ADMINISTRATIF' | 'GARANTIE' | 'FORMULAIRES' | 'PERSONNEL' | 'MATERIEL' | 'ENTREPRISE' | 'EXTERNES' | 'FINANCIERE';
export const LIBELLES_PARTIE: Record<PartieDossier, string> = {
  GARDE: 'Pages de garde', ADMINISTRATIF: 'Pièces administratives', GARANTIE: 'Garantie de soumission', FORMULAIRES: 'Formulaires',
  PERSONNEL: 'Personnel', MATERIEL: 'Matériel', ENTREPRISE: 'Pièces de l’entreprise', EXTERNES: 'Pièces externes', FINANCIERE: 'Offre financière',
};

/**
 * Nature d'une pièce :
 * GENEREE : produite par l'application à partir des données ; JOINTE : fichier à téléverser (scan signé, pièce d'un tiers) ;
 * NEANT : formulaire qui peut être déclaré « NÉANT » ou joint.
 */
export type NaturePiece = 'GENEREE' | 'JOINTE' | 'NEANT';
export interface DefinitionPiece {
  code: string; partie: PartieDossier; libelle: string; nature: NaturePiece; lien?: string; facultative?: boolean;
  /** Document généré que l'entreprise peut remplacer par son propre fichier */
  remplacable?: boolean;
}

export const PIECES_DOSSIER: DefinitionPiece[] = [
  // Dossier · chaque dossier repose sur SON DAO : sans DAO, pas de dossier
  { code: 'DAO', partie: 'EXTERNES', libelle: 'DAO du dossier', nature: 'GENEREE' },
  { code: 'GARDE_TECHNIQUE', partie: 'GARDE', libelle: 'Page de garde · offre technique', nature: 'GENEREE', lien: '/page-de-garde' },
  { code: 'GARDE_FINANCIERE', partie: 'GARDE', libelle: 'Page de garde · offre financière', nature: 'GENEREE', lien: '/page-de-garde' },
  ...PIECES_EXIGEES.map((t) => ({ code: `SECOP_${t}`, partie: 'ADMINISTRATIF' as const, libelle: LIBELLES_PIECE[t], nature: 'GENEREE' as const, lien: '/secop' })),
  { code: 'GARANTIE', partie: 'GARANTIE', libelle: 'Garantie de soumission (caution ou déclaration signée)', nature: 'JOINTE' },
  { code: 'FORM_RENSEIGNEMENTS', partie: 'FORMULAIRES', libelle: 'Renseignements sur la société', nature: 'GENEREE', lien: '/parametres/entreprise' },
  { code: 'FORM_QUALIFICATION', partie: 'FORMULAIRES', libelle: 'Formulaire de qualification', nature: 'GENEREE', lien: '/parametres/entreprise' },
  { code: 'PLAN_CHARGE', partie: 'FORMULAIRES', libelle: 'Plan de charge (date de remise et six mois suivants)', nature: 'NEANT' },
  { code: 'MARCHES_RESILIES', partie: 'FORMULAIRES', libelle: 'Marchés résiliés (douze derniers mois)', nature: 'NEANT' },
  { code: 'LITIGES', partie: 'FORMULAIRES', libelle: 'Litiges en cours', nature: 'NEANT' },
  { code: 'PROVENANCE_MATERIAUX', partie: 'FORMULAIRES', libelle: 'Fiche de provenance des matériaux', nature: 'NEANT' },
  { code: 'REFERENCES', partie: 'FORMULAIRES', libelle: 'Marchés similaires (références)', nature: 'GENEREE', lien: '/marches-similaires' },
  { code: 'PERSONNEL', partie: 'PERSONNEL', libelle: 'Personnel proposé et CV', nature: 'GENEREE', lien: '/experts' },
  { code: 'DIPLOMES', partie: 'PERSONNEL', libelle: 'Diplômes du personnel', nature: 'GENEREE', lien: '/experts' },
  { code: 'MATERIEL', partie: 'MATERIEL', libelle: 'Matériel affecté (tableau du DAO)', nature: 'GENEREE', lien: '/materiel' },
  { code: 'MATERIEL_JUSTIFICATIFS', partie: 'MATERIEL', libelle: 'Justificatifs du matériel', nature: 'GENEREE', lien: '/materiel' },
  // Documents rédigés par l'entreprise : générés automatiquement, remplaçables par un fichier de l'entreprise
  // Projet · pièces du schéma de l'offre technique (présentation, groupement, lettre de soumission)
  { code: 'PRESENTATION', partie: 'ENTREPRISE', libelle: 'Présentation de l’entreprise', nature: 'GENEREE', remplacable: true, lien: '/parametres/entreprise' },
  { code: 'ACCORD_GROUPEMENT', partie: 'ENTREPRISE', libelle: 'Accord de groupement', nature: 'GENEREE', remplacable: true },
  { code: 'LETTRE_SOUMISSION', partie: 'ENTREPRISE', libelle: 'Lettre de soumission', nature: 'GENEREE' },
  { code: 'METHODOLOGIE', partie: 'ENTREPRISE', libelle: 'Méthodologie d’exécution', nature: 'GENEREE', remplacable: true },
  { code: 'PLANNING', partie: 'ENTREPRISE', libelle: 'Planning d’exécution', nature: 'GENEREE', remplacable: true },
  { code: 'PROCURATION', partie: 'ENTREPRISE', libelle: 'Procuration écrite du signataire', nature: 'GENEREE', remplacable: true, lien: '/parametres/entreprise' },
  { code: 'ENGAGEMENT_DEONTOLOGIE', partie: 'ENTREPRISE', libelle: 'Lettre d’engagement et de déontologie', nature: 'GENEREE', remplacable: true, lien: '/parametres/entreprise' },
  // Dossier DPX · agrément technique, attestations de bonne exécution
  { code: 'PIECES_TECHNIQUES', partie: 'EXTERNES', libelle: 'Pièces techniques (agrément, attestations de bonne exécution)', nature: 'JOINTE', facultative: true },
  { code: 'CERTIFICAT_VISITE', partie: 'EXTERNES', libelle: 'Certificat de visite de site', nature: 'JOINTE', facultative: true },
  { code: 'RECU_ACHAT', partie: 'EXTERNES', libelle: 'Reçu d’achat du DAO', nature: 'JOINTE' },
  { code: 'PLANS', partie: 'EXTERNES', libelle: 'Plans', nature: 'JOINTE', facultative: true },
  // Lot 6 · Une fiche par fourniture (liste du marché) : contrôlée article par article
  { code: 'FICHES_TECHNIQUES', partie: 'EXTERNES', libelle: 'Fiches techniques des fournitures', nature: 'GENEREE' },
  { code: 'AUTORISATION_FABRICANT', partie: 'EXTERNES', libelle: 'Autorisation du fabricant', nature: 'JOINTE', facultative: true },
  // Projet · offre financière : détermination des prix, pro forma, bordereaux, liste des fournitures
  { code: 'DETERMINATION_PRIX', partie: 'FINANCIERE', libelle: 'Détermination des prix', nature: 'GENEREE', remplacable: true },
  { code: 'PROFORMA', partie: 'FINANCIERE', libelle: 'Facture pro forma', nature: 'GENEREE', remplacable: true },
  { code: 'DQE', partie: 'FINANCIERE', libelle: 'Devis quantitatif et estimatif (DQE)', nature: 'GENEREE' },
  { code: 'BPU', partie: 'FINANCIERE', libelle: 'Bordereau des prix unitaires (BPU)', nature: 'GENEREE' },
  { code: 'LISTE_FOURNITURES', partie: 'FINANCIERE', libelle: 'Liste des fournitures et calendrier de livraison', nature: 'GENEREE', remplacable: true },
];

/** DEROGATION : pièce incomplète que l'utilisateur a choisi de passer outre (motif conservé, avertissement maintenu). */
export type StatutPieceDossier = 'OK' | 'A_COMPLETER' | 'EXPIREE' | 'NEANT' | 'NON_EXIGEE' | 'DEROGATION';

/** Choix de l'utilisateur pour une pièce : fichier joint, « NÉANT », ou pièce non exigée par ce DAO. */
export interface SaisiePiece { code: string; statut: 'JOINTE' | 'NEANT' | 'NON_EXIGEE' | 'DEROGATION'; nomOrigine?: string | null; dateExpiration?: string | null; motif?: string | null }

/** Données nécessaires au calcul (rassemblées par le serveur, isolées par entreprise). */
export interface EtatDonneesDossier {
  dateLimite: string; // AAAA-MM-JJ
  entreprise: {
    ifu: string | null; adresse: string | null; telephone: string | null; email: string | null; rccm: string | null; qualiteSignataire: string | null;
    /** Étape 3 · Contrôlés seulement s'ils sont fournis (undefined : non suivis) */
    anneeEnregistrement?: string | null; signataireNom?: string | null;
    /** Procuration · vide ou null : le gérant signe lui-même, procuration non exigée */
    mandataireNom?: string | null;
  };
  /** Planning · délai d'exécution du marché (undefined : non suivi) */
  delaiJours?: number | null;
  /** Dossier · DAO du dossier conservé (undefined : non suivi) */
  dao?: boolean;
  /** Planning · date de démarrage (undefined : non suivie) ; exigée pour un délai court */
  dateDemarrage?: string | null;
  secop: { manquantes: TypePiece[]; expirees: TypePiece[] };
  lignes: { nombre: number; sansPrix: number };
  experts: { nombre: number; sansDiplome: number; alertesNonIgnorees: number };
  materiel: { exige: number; manques: number; sansJustificatif: number; manquesNoms?: string[]; sansJustificatifNoms?: string[] };
  /** Lot 6 · Fiches techniques : nombre de fournitures listées et désignations sans fiche (undefined : non suivi) */
  fiches?: { articles: number; sansFiche: string[] };
  /** Lot 6 · Personnel exigé par le DAO : postes non pourvus, experts affectés sans diplôme (undefined ou 0 poste : non suivi) */
  postes?: { nombre: number; nonPourvus: string[]; sansDiplome: string[] };
  references: number;
  saisies: SaisiePiece[];
  /** Projet · type de procédure, nature et groupement (pièces exigées). Absent : travaux, hors groupement. */
  contexte?: ContexteProjet;
}

export interface ElementChecklist {
  code: string; partie: PartieDossier; libelle: string; nature: NaturePiece; statut: StatutPieceDossier;
  /** Ce qu'il faut faire (vide si la pièce est en ordre). */
  message: string;
  lien?: string;
  facultative?: boolean;
  nomOrigine?: string | null;
  remplacable?: boolean;
}

export interface ChecklistDossier { elements: ElementChecklist[]; pourcentage: number; aCompleter: number; complet: boolean; /** Lot 6 · pièces passées outre */ derogations?: number }

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Statut d'une pièce générée : vide si en ordre, sinon le message de ce qui manque. */
function manqueGeneree(code: string, e: EtatDonneesDossier): { statut: StatutPieceDossier; message: string } {
  const ok = { statut: 'OK' as const, message: '' };
  const manque = (message: string) => ({ statut: 'A_COMPLETER' as const, message });
  if (code.startsWith('SECOP_')) {
    const t = code.slice(6) as TypePiece;
    if (e.secop.expirees.includes(t)) return { statut: 'EXPIREE', message: `Expirée à la date limite de dépôt : ${LIBELLES_PIECE[t]} à renouveler.` };
    if (e.secop.manquantes.includes(t)) return manque(`Il manque : ${LIBELLES_PIECE[t]} (à ajouter dans le Dossier administratif SECOP).`);
    return ok;
  }
  const champsEntreprise = (champs: (keyof EtatDonneesDossier['entreprise'])[]) => {
    const LIB: Record<string, string> = { ifu: 'IFU', adresse: 'adresse', telephone: 'téléphone', email: 'email', rccm: 'RCCM', qualiteSignataire: 'qualité du signataire', anneeEnregistrement: 'année d’enregistrement', signataireNom: 'nom du signataire' };
    const vides = champs.filter((k) => e.entreprise[k] !== undefined && !e.entreprise[k]?.trim());
    return vides.length ? manque(`À saisir dans « Fiche de l’entreprise » : ${vides.map((k) => LIB[k]).join(', ')}.`) : ok;
  };
  switch (code) {
    case 'GARDE_TECHNIQUE': case 'GARDE_FINANCIERE': return champsEntreprise(['ifu']);
    case 'FORM_RENSEIGNEMENTS': return champsEntreprise(['ifu', 'rccm', 'adresse', 'telephone', 'email', 'anneeEnregistrement', 'signataireNom']);
    case 'FORM_QUALIFICATION': return champsEntreprise(['qualiteSignataire', 'signataireNom']);
    case 'REFERENCES': return e.references ? ok : manque('Aucun marché similaire saisi.');
    case 'PERSONNEL':
      // Lot 6 · Postes exigés par le DAO : chacun doit être pourvu
      if (e.postes?.nombre) return e.postes.nonPourvus.length ? manque(`Poste${e.postes.nonPourvus.length > 1 ? 's' : ''} non pourvu${e.postes.nonPourvus.length > 1 ? 's' : ''} : ${e.postes.nonPourvus.join(', ')}.`) : ok;
      if (!e.experts.nombre) return manque('Aucun expert enregistré.');
      return e.experts.alertesNonIgnorees ? manque(`${pluriel(e.experts.alertesNonIgnorees, 'expert')} avec une année de diplôme à vérifier.`) : ok;
    case 'DIPLOMES':
      if (e.postes?.nombre) return e.postes.sansDiplome.length ? manque(`Diplôme manquant : ${e.postes.sansDiplome.join(', ')}.`) : ok;
      return !e.experts.nombre ? manque('Aucun expert enregistré.') : e.experts.sansDiplome ? manque(`${pluriel(e.experts.sansDiplome, 'diplôme')} à joindre.`) : ok;
    case 'MATERIEL':
      if (!e.materiel.exige) return manque('Liste du matériel exigé par le DAO vide : à vérifier sur le Détail marché.');
      if (!e.materiel.manques) return ok;
      if (e.materiel.manquesNoms?.length) return manque(`Matériel non couvert par votre parc : ${e.materiel.manquesNoms.join(', ')}.`);
      return manque(e.materiel.manques > 1 ? `${e.materiel.manques} matériels exigés non couverts par votre parc.` : '1 matériel exigé non couvert par votre parc.');
    case 'MATERIEL_JUSTIFICATIFS':
      if (!e.materiel.sansJustificatif) return ok;
      if (e.materiel.sansJustificatifNoms?.length) return manque(`Justificatif manquant (facture, carte grise ou mise à disposition) : ${e.materiel.sansJustificatifNoms.join(', ')}.`);
      return manque(`${pluriel(e.materiel.sansJustificatif, 'matériel')} sans justificatif (facture, carte grise ou mise à disposition).`);
    case 'FICHES_TECHNIQUES':
      if (!e.fiches) return manque('Pièce à joindre.');
      if (!e.fiches.articles) return manque('Saisissez la liste des fournitures qui demandent une fiche technique.');
      return e.fiches.sansFiche.length ? manque(`Fiche technique manquante pour : ${e.fiches.sansFiche.join(', ')}.`) : ok;
    case 'ENGAGEMENT_DEONTOLOGIE': return champsEntreprise(['signataireNom', 'qualiteSignataire']);
    case 'METHODOLOGIE': return e.lignes.nombre ? ok : manque('Aucune ligne dans l’offre financière : les sections suivent les chapitres du DQE.');
    case 'PLANNING':
      if (!e.lignes.nombre) return manque('Aucune ligne dans l’offre financière.');
      if (e.delaiJours === null) return manque('Délai d’exécution à saisir (paramètres de prix du Détail marché).');
      // Délai court : sans date de démarrage, on ne sait pas à quelle période correspondent ces jours
      if (e.dateDemarrage !== undefined && !e.dateDemarrage && (e.delaiJours ?? 0) > 0 && (e.delaiJours ?? 0) <= DELAI_COURT_JOURS) return manque(`Délai court (${e.delaiJours} jours) : saisissez la date de démarrage pour situer la période d’exécution.`);
      return ok;
    case 'PROCURATION':
      // Le gérant signe lui-même : pas de procuration
      return e.entreprise.mandataireNom === undefined || e.entreprise.mandataireNom?.trim() ? champsEntreprise(['signataireNom']) : { statut: 'NON_EXIGEE', message: '' };
    case 'LETTRE_SOUMISSION':
      if (!e.lignes.nombre) return manque('Aucune ligne dans l’offre financière.');
      return champsEntreprise(['ifu', 'adresse', 'telephone', 'qualiteSignataire']);
    case 'DAO': return e.dao === false ? manque('Joignez le DAO de ce dossier (Documents de référence) : sans DAO, pas de dossier.') : ok;
    case 'PRESENTATION': return champsEntreprise(['adresse', 'telephone', 'anneeEnregistrement']);
    case 'LISTE_FOURNITURES':
      if (!e.lignes.nombre) return manque('Aucune ligne dans l’offre financière.');
      return e.delaiJours === null ? manque('Délai de livraison à saisir (paramètres de prix du Détail marché).') : ok;
    case 'DQE': case 'BPU': case 'DETERMINATION_PRIX': case 'PROFORMA':
      if (!e.lignes.nombre) return manque('Aucune ligne dans l’offre financière.');
      return e.lignes.sansPrix ? manque(`${pluriel(e.lignes.sansPrix, 'ligne')} sans prix unitaire.`) : ok;
    default: return ok;
  }
}

/** Checklist complète : statut de chaque pièce, pourcentage (pièces non exigées exclues), nombre à compléter. */
export function evaluerDossier(e: EtatDonneesDossier): ChecklistDossier {
  const saisie = new Map(e.saisies.map((s) => [s.code, s]));
  const contexte: ContexteProjet = e.contexte ?? { procedure: null, nature: 'TRAVAUX', groupement: false };
  const brut: ElementChecklist[] = PIECES_DOSSIER.map((d) => {
    const s = saisie.get(d.code);
    const base = { code: d.code, partie: d.partie, libelle: d.libelle, nature: d.nature, lien: d.lien, facultative: d.facultative, nomOrigine: s?.nomOrigine ?? null };
    // Projet · pièce non exigée pour ce type de procédure ou cette nature de marché
    if (!pieceExigee(d.code, contexte)) return { ...base, statut: 'NON_EXIGEE', message: 'Non exigée pour ce type de projet.' };
    if (s?.statut === 'NON_EXIGEE') return { ...base, statut: 'NON_EXIGEE', message: '' };
    // Document généré remplacé par le fichier de l'entreprise
    if (d.nature === 'GENEREE' && d.remplacable && s?.statut === 'JOINTE') return { ...base, statut: 'OK', message: '', remplacable: true };
    if (d.nature === 'GENEREE') return { ...base, ...manqueGeneree(d.code, e), remplacable: d.remplacable };
    if (s?.statut === 'NEANT' && d.nature === 'NEANT') return { ...base, statut: 'NEANT', message: '' };
    if (s?.statut === 'JOINTE') {
      if (s.dateExpiration && s.dateExpiration < e.dateLimite) return { ...base, statut: 'EXPIREE', message: `Expire le ${s.dateExpiration}, avant la date limite de dépôt : à renouveler.` };
      return { ...base, statut: 'OK', message: '' };
    }
    return { ...base, statut: 'A_COMPLETER', message: d.nature === 'NEANT' ? 'Joindre le formulaire rempli, ou déclarer « NÉANT ».' : `Pièce à joindre${d.facultative ? ' (ou « non exigée » si le DAO ne la demande pas)' : ''}.` };
  });
  // Lot 6 · « Passer outre » : la pièce incomplète est acceptée, mais le manque et le motif restent affichés
  const elements = brut.map((x) => {
    const s = saisie.get(x.code);
    if (s?.statut !== 'DEROGATION' || (x.statut !== 'A_COMPLETER' && x.statut !== 'EXPIREE')) return x;
    return { ...x, statut: 'DEROGATION' as const, message: `Passé outre : ${x.message}${s.motif ? ` Motif : ${s.motif}` : ''}` };
  });
  const comptees = elements.filter((x) => x.statut !== 'NON_EXIGEE');
  const enOrdre = comptees.filter((x) => x.statut === 'OK' || x.statut === 'NEANT' || x.statut === 'DEROGATION').length;
  const aCompleter = comptees.length - enOrdre;
  return { elements, pourcentage: comptees.length ? Math.round((enOrdre / comptees.length) * 100) : 100, aCompleter, complet: aCompleter === 0,
    derogations: elements.filter((x) => x.statut === 'DEROGATION').length };
}

/** Résumé pour les listes (Soumissions, tableau de bord). */
export interface CompletudeMarche { marcheId: number; pourcentage: number; aCompleter: number; complet: boolean }
