// Partie 8 — Marchés publics suivis (partagé frontend / backend)
export interface MarcheVue {
  id: number;
  entrepriseId: number | null;
  entrepriseNom: string | null;
  numeroDao: string;
  autoriteContractante: string;
  objetMarche: string;
  epicentreExecution: string;
  dateLimiteDepot: string | null; // ISO, facultative (null : non encore connue)
  montantCautionExige: number;
  statutSoumission: string | null;
  nomPrm: string | null;
  /** Partie 6 · Faux : prix libres, aucune alerte mercuriale. */
  utiliserMercuriale: boolean;
  /** Partie 6 · Enveloppe prévisionnelle HT du DAO (montant E de la formule de l'offre anormalement basse). */
  montantPrevisionnelHT: number | null;
  lot: string | null;
  sourceFinancement: string | null;
  coefOabBas: number;
  coefOabHaut: number;
  /** Planning · Délai d'exécution (jours), null si inconnu. */
  delaiExecutionJours?: number | null;
  /** Planning · Date de démarrage AAAA-MM-JJ (null : non fixée) ; la date de fin s'en déduit avec le délai. */
  dateDemarrage?: string | null;
  /** Dossier · version de mercuriale qui a servi de guide (null : celle en vigueur) */
  mercurialeVersionId?: number | null;
  /** Projet · type de procédure (ODS, CR, AMI, DPX, AO, AUTRE), nom libre si « AUTRE », nature du marché */
  typeProcedure?: string | null;
  procedureAutre?: string | null;
  natureMarche?: string | null;
  /** Archives · Nom du DAO d'origine conservé (null si aucun) */
  daoNomOrigine?: string | null;
}

/** Archives · Version enregistrée d'un dossier monté */
export interface ArchiveDossier { id: number; marcheId: number; numeroDao: string; objetMarche: string; version: number; libelle: string; taille: number; completude: number; totalTTC: number | null; creeLe: string }

/** Partie 6 · Paramètres modifiables d'un marché (page Détail marché). */
export interface ParametresMarcheData {
  utiliserMercuriale?: boolean;
  montantPrevisionnelHT?: number | null;
  coefOabBas?: number;
  coefOabHaut?: number;
  delaiExecutionJours?: number | null;
  /** Projet · type de procédure (ODS, CR, AMI, DPX, AO, AUTRE), nom libre si « AUTRE », nature du marché */
  typeProcedure?: string | null;
  procedureAutre?: string | null;
  natureMarche?: string | null;
  /** Planning · date de démarrage AAAA-MM-JJ (null efface) */
  dateDemarrage?: string | null;
  /** Statut du projet : BROUILLON, DEPOSE, ATTRIBUE, NON_RETENU, ABANDONNE */
  statutSoumission?: string;
  /** Date limite de dépôt, saisissable après la création (null : non connue). */
  dateLimiteDepot?: string | null;
}

export interface NouveauMarcheData {
  /** Ignoré par le serveur : le marché est rattaché à l'entreprise de l'utilisateur connecté. */
  entrepriseId?: number;
  numeroDao: string;
  autoriteContractante: string;
  objetMarche: string;
  epicentreExecution: string;
  dateLimiteDepot?: string | null; // AAAA-MM-JJTHH:mm ou AAAA-MM-JJ, facultative
  montantCautionExige: number;
  /** Partie 5 du manuel — Personne Responsable des Marchés (facultatif). */
  nomPrm?: string;
  /** Partie 6 · Facultatifs, repris du DAO importé. */
  utiliserMercuriale?: boolean;
  montantPrevisionnelHT?: number;
  lot?: string;
  sourceFinancement?: string;
  /** Partie 10 · Matériel exigé par le DAO (tableau « Nombre minimum requis »). */
  materielExige?: { designation: string; quantite: number }[];
  /** Planning · Délai d'exécution (jours) repris du DAO. */
  delaiExecutionJours?: number;
  /** Lettre de soumission · modèle repris du DAO à l'import */
  modeleLettre?: string | null;
  /** Projet · type de procédure (ODS, CR, AMI, DPX, AO, AUTRE), nom libre si « AUTRE », nature du marché */
  typeProcedure?: string | null;
  procedureAutre?: string | null;
  natureMarche?: string | null;
  /** Archives · Fichier DAO conservé à l'analyse (renvoyé par /api/dao/analyser) */
  fichierDao?: string;
  nomFichierDao?: string;
}

/** Partie 19.3 — Ligne du bordereau des prix d'un marché. */
export interface LigneOffreVue {
  id: number;
  numItem: string;
  designation: string;
  codeArticle: string | null;
  unite: string | null;
  quantite: number;
  prixUnitaireHT: number;
  totalHT: number;
  alerteMercuriale: 'CONFORME' | 'DEPASSEMENT' | 'OFFRE_BASSE' | 'HORS_MERCURIALE';
  /** Étape 2 · Chapitre et sous-chapitre du DQE (null si la ligne n'en a pas). */
  chapitre?: string | null;
  sousChapitre?: string | null;
}

export interface NouvelleLigneData {
  /** Article de la mercuriale choisi (prioritaire), sinon recherche par code ou désignation. */
  mercurialeArticleId?: number;
  codeArticle?: string;
  designation?: string;
  quantite: number;
  prixUnitaireHT: number;
  /** Partie 6 · Numéro d'article et unité repris du DAO (« I.2 », « m² »). */
  numItem?: string;
  unite?: string;
  /** Étape 2 · Chapitre et sous-chapitre du DQE. */
  chapitre?: string;
  sousChapitre?: string;
}
