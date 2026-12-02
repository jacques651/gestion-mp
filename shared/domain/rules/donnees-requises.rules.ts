// Partie 10 du manuel (Checklist) · Données requises pour monter un dossier complet
// Fonction pure : le serveur fournit les faits, la règle décide du statut de chaque élément.
import { LIBELLES_PIECE, type TypePiece } from '@domain/entities/PieceSecop';
import { verifierDossierComplet } from '@domain/rules/secop.rules';

/** PRESENT / MANQUANT ; A_VENIR : module pas encore disponible dans cette version (non compté). */
export type StatutDonnee = 'PRESENT' | 'MANQUANT' | 'A_VENIR';

export interface DonneeRequise {
  cle: 'dao' | 'mercuriale' | 'secop' | 'entreprise' | 'cv' | 'references';
  titre: string;
  description: string;
  statut: StatutDonnee;
  detail: string;
  lien: string | null;
  action: string;
}

export interface FaitsDossier {
  nombreMarches: number;
  /** Épicentre du marché le plus récent (OUAGADOUGOU par défaut) */
  epicentreReference: string;
  annee: number;
  versionsMercuriale: { epicentre: string; anneeVersion: number }[];
  pieces: { typePiece: TypePiece; dateExpiration: string }[];
  dateReference: string;
  entreprise: { ifu?: string | null; rccm?: string | null; adresse?: string | null; aUnLogo?: boolean } | null;
  /** Partie 6 · Nombre d'experts saisis (non fourni : module considéré comme indisponible) */
  nombreExperts?: number;
  /** Références (marchés similaires) saisies ; absent : module non branché */
  nombreReferences?: number;
}

export interface EtatDonneesRequises { elements: DonneeRequise[]; prets: number; total: number }

const rempli = (v?: string | null) => !!v && v.trim() !== '';

export function etatDonneesRequises(f: FaitsDossier): EtatDonneesRequises {
  const merc = f.versionsMercuriale.some((v) => v.epicentre === f.epicentreReference && v.anneeVersion === f.annee);
  const autres = f.versionsMercuriale.filter((v) => v.epicentre === f.epicentreReference).map((v) => v.anneeVersion);
  const secop = verifierDossierComplet(f.pieces, f.dateReference);
  const manquantsEntreprise = (['ifu', 'rccm', 'adresse'] as const).filter((k) => !rempli(f.entreprise?.[k]))
    .map((k) => ({ ifu: 'IFU', rccm: 'RCCM', adresse: 'adresse' })[k]);

  const elements: DonneeRequise[] = [
    {
      cle: 'dao', titre: 'DAO (dossier d’appel d’offres)', description: 'Le DAO importé en PDF ou saisi : numéro, autorité, date limite, quantités.',
      statut: f.nombreMarches > 0 ? 'PRESENT' : 'MANQUANT',
      detail: f.nombreMarches > 0 ? `${f.nombreMarches} marché(s) enregistré(s).` : 'Aucun marché : importez le DAO.',
      lien: '/marches/importer', action: 'Importer un DAO',
    },
    {
      cle: 'mercuriale', titre: 'Mercuriale', description: 'Prix de référence de l’année et de l’épicentre du lieu d’exécution.',
      statut: merc ? 'PRESENT' : 'MANQUANT',
      detail: merc ? `Mercuriale ${f.epicentreReference} ${f.annee} disponible.`
        : `Mercuriale ${f.epicentreReference} ${f.annee} absente${autres.length ? ` (disponible : ${autres.join(', ')})` : ''}.`,
      lien: '/mercuriale', action: 'Voir ou importer la mercuriale',
    },
    {
      cle: 'secop', titre: 'Pièces administratives (SECOP)', description: 'ASF, CNSS, ANPE et attestation de soumission, valides.',
      statut: secop.complet ? 'PRESENT' : 'MANQUANT',
      detail: secop.complet ? 'Toutes les pièces sont valides à ce jour.'
        : `Manquantes ou expirées : ${secop.manquantes.map((t) => LIBELLES_PIECE[t]).join(', ')}.`,
      lien: '/secop', action: 'Ajouter des pièces',
    },
    {
      cle: 'entreprise', titre: 'Fiche entreprise', description: 'IFU, RCCM et adresse (papier en-tête de la lettre de soumission).',
      statut: f.entreprise && !manquantsEntreprise.length ? 'PRESENT' : 'MANQUANT',
      detail: !f.entreprise ? 'Aucune entreprise rattachée au compte.'
        : manquantsEntreprise.length ? `À compléter : ${manquantsEntreprise.join(', ')}.`
        : `IFU, RCCM et adresse renseignés.${f.entreprise.aUnLogo === undefined ? '' : f.entreprise.aUnLogo ? ' Logo importé.' : ' Logo conseillé (lettre et page de garde).'}`,
      lien: '/parametres/entreprise', action: 'Compléter la fiche',
    },
    f.nombreExperts === undefined ? {
      cle: 'cv', titre: 'CV des experts', description: 'Au moins un CV du personnel clé proposé.',
      statut: 'A_VENIR', detail: 'Module CV prévu dans une prochaine version.', lien: null, action: 'Bientôt disponible',
    } : {
      cle: 'cv', titre: 'CV des experts', description: 'Au moins un CV du personnel clé proposé.',
      statut: f.nombreExperts > 0 ? 'PRESENT' : 'MANQUANT',
      detail: f.nombreExperts > 0 ? `${f.nombreExperts} expert(s) saisi(s) : un CV par expert dans l’enveloppe B.` : 'Aucun expert saisi.',
      lien: '/experts', action: 'Ajouter un expert',
    },
    // Module Références disponible : nombre de marchés similaires saisis
    f.nombreReferences === undefined ? {
      cle: 'references', titre: 'Références', description: 'Au moins un marché similaire déjà exécuté (attestations de bonne fin).',
      statut: 'A_VENIR', detail: 'Module Références prévu dans une prochaine version.', lien: null, action: 'Bientôt disponible',
    } : {
      cle: 'references', titre: 'Références', description: 'Au moins un marché similaire déjà exécuté (attestations de bonne fin).',
      statut: f.nombreReferences > 0 ? 'PRESENT' : 'MANQUANT',
      detail: f.nombreReferences > 0 ? `${f.nombreReferences} référence(s) saisie(s), classées par domaine.` : 'Aucune référence saisie.',
      lien: '/marches-similaires', action: 'Ajouter des références',
    },
  ];
  const comptes = elements.filter((e) => e.statut !== 'A_VENIR');
  return { elements, prets: comptes.filter((e) => e.statut === 'PRESENT').length, total: comptes.length };
}
