// Partie 6.3 du manuel — Simulateur de déboursé sec : du coût direct au prix de vente TTC (fonction pure)
import { calculerTVA, type RegimeImposition } from '@domain/rules/fiscalite.rules';

export interface EntreeDebourse {
  materiaux: number;
  mainOeuvre: number;
  materiel: number;
  fraisGenerauxPct: number;
  margePct: number;
  regimeImposition: RegimeImposition;
  financementExterieur: boolean;
  /** Partie 6.3 du manuel — rabais global (%), appliqué uniformément sur le prix HT. 0 par défaut. */
  rabaisPct?: number;
}

/** Partie 6.3 du manuel — fourchette de bénéfice généralement constatée. */
export const MARGE_RECOMMANDEE = { min: 5, max: 15 } as const;
export const MESSAGE_MARGE_HORS_FOURCHETTE = 'Marge hors de la fourchette recommandée (5% à 15%).';

export function margeHorsFourchette(margePct: number): boolean {
  return margePct < MARGE_RECOMMANDEE.min || margePct > MARGE_RECOMMANDEE.max;
}

/** Partie 6.3 du manuel — Rabais uniforme sur un prix unitaire HT (arrondi au franc). */
export function appliquerRabais(prixHT: number, rabaisPct: number): number {
  return Math.round(prixHT * (1 - rabaisPct / 100));
}

export interface ResultatDebourse {
  debourseSec: number;
  fraisGeneraux: number;
  prixRevient: number;
  marge: number;
  /** Prix HT avant rabais (= prix de revient + marge). */
  prixVenteHTAvantRabais: number;
  rabais: number;
  prixVenteHT: number;
  tva: number;
  prixVenteTTC: number;
  /** Coefficient de vente (prix HT / déboursé sec), utile pour comparer les offres. */
  coefficientVente: number;
}

/** Arrondi au franc CFA (pas de centimes). */
const fcfa = (n: number) => Math.round(n);

/** Contrôle des saisies : montants positifs ou nuls, pourcentages entre 0 et 1000. */
export function validerDebourse(e: Partial<EntreeDebourse>): string[] {
  const p: string[] = [];
  for (const k of ['materiaux', 'mainOeuvre', 'materiel'] as const) {
    if (typeof e[k] !== 'number' || !Number.isFinite(e[k]) || e[k]! < 0) p.push(`${k} doit être un montant positif ou nul`);
  }
  for (const k of ['fraisGenerauxPct', 'margePct'] as const) {
    if (typeof e[k] !== 'number' || !Number.isFinite(e[k]) || e[k]! < 0 || e[k]! > 1000) p.push(`${k} doit être un pourcentage entre 0 et 1000`);
  }
  if (e.regimeImposition !== 'RNI' && e.regimeImposition !== 'CSI') p.push('regimeImposition RNI ou CSI');
  if (typeof e.financementExterieur !== 'boolean') p.push('financementExterieur (oui/non) obligatoire');
  if (e.rabaisPct !== undefined && (typeof e.rabaisPct !== 'number' || !Number.isFinite(e.rabaisPct) || e.rabaisPct < 0 || e.rabaisPct >= 100)) {
    p.push('rabaisPct doit être un pourcentage entre 0 et 99');
  }
  return p;
}

/**
 * Partie 6.3 — Étapes du calcul :
 * 1. Déboursé sec = matériaux + main-d'œuvre + matériel
 * 2. Prix de revient = DS + frais généraux (en % du DS)
 * 3. Prix de vente HT = prix de revient + marge (en % du prix de revient), moins le rabais uniforme éventuel
 * 4. TVA = calculerTVA (Partie 14.1)   5. Prix de vente TTC = HT + TVA
 */
export function calculerPrixVente(e: EntreeDebourse): ResultatDebourse {
  const debourseSec = fcfa(e.materiaux + e.mainOeuvre + e.materiel);
  const fraisGeneraux = fcfa((debourseSec * e.fraisGenerauxPct) / 100);
  const prixRevient = debourseSec + fraisGeneraux;
  const marge = fcfa((prixRevient * e.margePct) / 100);
  const prixVenteHTAvantRabais = prixRevient + marge;
  // Partie 6.3 du manuel — le rabais s'applique de manière uniforme (même pourcentage sur chaque ligne)
  const prixVenteHT = appliquerRabais(prixVenteHTAvantRabais, e.rabaisPct ?? 0);
  const rabais = prixVenteHTAvantRabais - prixVenteHT;
  const tva = fcfa(calculerTVA(prixVenteHT, e.regimeImposition, e.financementExterieur));
  return {
    debourseSec, fraisGeneraux, prixRevient, marge, prixVenteHTAvantRabais, rabais, prixVenteHT, tva,
    prixVenteTTC: prixVenteHT + tva,
    coefficientVente: debourseSec > 0 ? Math.round((prixVenteHT / debourseSec) * 1000) / 1000 : 0,
  };
}
