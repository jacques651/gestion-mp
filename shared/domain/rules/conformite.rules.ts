// Partie 3.1 — Dispense d'expérience pour les jeunes PME
/** Plafond (inclus) des marchés ouverts aux jeunes PME sans expérience : 300 millions FCFA. */
export const SEUIL_JEUNE_PME_FCFA = 300_000_000;

/** Fonction pure : la jeune PME est-elle dispensée de l'exigence d'expérience ? */
export function estDispenseExperience(estJeunePME: boolean, montantMarche: number): boolean {
  // Montant invalide : pas de dispense
  if (!Number.isFinite(montantMarche) || montantMarche <= 0) return false;
  return estJeunePME && montantMarche <= SEUIL_JEUNE_PME_FCFA;
}
