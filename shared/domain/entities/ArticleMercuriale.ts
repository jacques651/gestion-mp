// Partie 13.3 — Article de la mercuriale des prix (référentiel annuel par épicentre)
export interface ArticleMercuriale {
  id?: number;
  codeArticle: string; // ex : "12.04"
  designation: string;
  unite: string;
  epicentre: string; // ex : "OUAGADOUGOU", "BOBO-DIOULASSO"
  anneeVersion: number; // ex : 2026
  prixMinimum: number;
  prixMoyen: number;
  prixMaximum: number;
}
