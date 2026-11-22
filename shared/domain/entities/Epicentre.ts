// Partie 13.2 — Épicentres de la mercuriale (liste à aligner sur l'édition officielle ARCOP)
export const EPICENTRES = [
  'OUAGADOUGOU', 'BOBO-DIOULASSO', 'KOUDOUGOU', 'OUAHIGOUYA', "FADA N'GOURMA",
  'KAYA', 'DEDOUGOU', 'BANFORA', 'DORI', 'TENKODOGO', 'GAOUA',
] as const;
export type Epicentre = (typeof EPICENTRES)[number];
