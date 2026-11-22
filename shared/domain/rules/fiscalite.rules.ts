// Partie 14.1 — Calcul de la TVA selon le régime d'imposition et la source de financement
export type RegimeImposition = 'RNI' | 'CSI';

/** Taux normal de TVA au Burkina Faso. */
export const TAUX_TVA = 0.18;

/** Fonction pure : TVA due sur un montant HT. */
export function calculerTVA(
  montantHT: number,
  regime: RegimeImposition,
  estFinancementExterieur: boolean
): number {
  // Montant invalide : aucune TVA
  if (!Number.isFinite(montantHT) || montantHT <= 0) return 0;
  // Financement extérieur (exonération) ou régime CSI : pas de TVA facturée
  if (estFinancementExterieur || regime === 'CSI') return 0;
  // Régime RNI : TVA 18 %
  return montantHT * TAUX_TVA;
}

/** Partie 14.2 — Montant TTC = HT + TVA. */
export function calculerTTC(
  montantHT: number,
  regime: RegimeImposition,
  estFinancementExterieur: boolean
): number {
  return montantHT + calculerTVA(montantHT, regime, estFinancementExterieur);
}
