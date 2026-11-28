// Partie 8 — Marchés publics suivis (partagé frontend / backend)
export interface MarcheVue {
  id: number;
  entrepriseId: number | null;
  entrepriseNom: string | null;
  numeroDao: string;
  autoriteContractante: string;
  objetMarche: string;
  epicentreExecution: string;
  dateLimiteDepot: string; // ISO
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
}

/** Partie 6 · Paramètres modifiables d'un marché (page Détail marché). */
export interface ParametresMarcheData {
  utiliserMercuriale?: boolean;
  montantPrevisionnelHT?: number | null;
  coefOabBas?: number;
  coefOabHaut?: number;
}

export interface NouveauMarcheData {
  /** Ignoré par le serveur : le marché est rattaché à l'entreprise de l'utilisateur connecté. */
  entrepriseId?: number;
  numeroDao: string;
  autoriteContractante: string;
  objetMarche: string;
  epicentreExecution: string;
  dateLimiteDepot: string; // AAAA-MM-JJTHH:mm ou AAAA-MM-JJ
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
