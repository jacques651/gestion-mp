// Partie 3.1 du manuel (conformité) · Résultat de l'analyse d'un DAO natif (partagé frontend / backend)
export interface LigneDao {
  numero?: string;
  designation: string;
  unite: string;
  quantite: number;
  /** Étape 2 · Chapitre (« I · Terrassements ») et sous-chapitre (« 7.1 · Réseau électrique ») repris du DQE du DAO. */
  chapitre?: string;
  sousChapitre?: string;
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
  /** Partie 3.1 · Source de financement globale (« Fonds Miniers de Développement (FMD) /Fonds Propres »). */
  sourceFinancement?: string;
  /** Planning · Délai d'exécution (jours) commun à tous les lots, s'il est indiqué sans lot. */
  delaiJours?: number;
  /** Partie 3.1 · Lots du DAO avec enveloppe prévisionnelle et caution propres à chacun. */
  lots?: LotDao[];
}

/** Partie 3.1 · Un lot du DAO. « tableau » : indice du DQE correspondant dans « tableaux » (même ordre). */
export interface LotDao {
  numero: number;
  intitule?: string;
  montantHT?: number;
  montantTTC?: number;
  caution?: number;
  source?: string;
  tableau?: number;
  /** Planning · Délai d'exécution du lot (jours). */
  delaiJours?: number;
}

export interface ResultatAnalyseDao {
  texteComplet: string;
  tableaux: { page?: number; lignes: LigneDao[] }[];
  metadonnees: MetadonneesDao;
  avertissements: string[];
  /** Vrai si le texte provient de l'OCR (DAO scanné) */
  ocr?: boolean;
  /** Archives · Fichier DAO d'origine conservé (à transmettre à la création du marché) */
  fichierDao?: string;
  nomFichierDao?: string;
  /** Lettre de soumission · modèle du DAO (texte tel quel, champs entre crochets), null si introuvable */
  modeleLettre?: string | null;
}
