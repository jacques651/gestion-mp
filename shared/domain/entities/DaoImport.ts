// Partie 3.1 du manuel (conformité) · Résultat de l'analyse d'un DAO natif (partagé frontend / backend)
export interface LigneDao {
  numero?: string;
  designation: string;
  unite: string;
  quantite: number;
}

export interface MetadonneesDao {
  numeroDao?: string;
  autorite?: string;
  objet?: string;
  /** Partie 3.1 du manuel : personne responsable des marchés, si explicitement nommée. */
  nomPrm?: string;
  /** AAAA-MM-JJ */
  dateLimite?: string;
  /** HH:mm, si l'heure figure dans le DAO */
  heureLimite?: string;
  caution?: number;
}

export interface ResultatAnalyseDao {
  texteComplet: string;
  tableaux: { page?: number; lignes: LigneDao[] }[];
  metadonnees: MetadonneesDao;
  avertissements: string[];
  /** Vrai si le texte provient de l'OCR (DAO scanné) */
  ocr?: boolean;
}
