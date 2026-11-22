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
}

export interface NouvelleLigneData {
  /** Article de la mercuriale choisi (prioritaire), sinon recherche par code ou désignation. */
  mercurialeArticleId?: number;
  codeArticle?: string;
  designation?: string;
  quantite: number;
  prixUnitaireHT: number;
}
