// Partie 13.3 · Comparateur de prix : prix saisi face à la mercuriale, avec un niveau d'alerte visuel
// Fonction pure, partagée frontend / backend, fondée sur verifierPrixMercuriale (mêmes seuils que le contrôle des lignes).
import type { ArticleMercuriale } from '@domain/entities';
import { SEUIL_OAB_RATIO, verifierPrixMercuriale, type StatutAlerte } from '@domain/rules/mercuriale.rules';

/** ROUGE : surfacturation · ORANGE : offre anormalement basse · VERT : dans la fourchette · NEUTRE : pas de comparaison */
export type NiveauAlerte = 'ROUGE' | 'ORANGE' | 'VERT' | 'NEUTRE';

export interface ResultatComparaison {
  niveau: NiveauAlerte;
  statut: StatutAlerte | null;
  message: string;
  totalSaisi: number;
  /** Écart du prix saisi par rapport au prix moyen, en % (null sans mercuriale) */
  ecartMoyenPct: number | null;
  /** Seuil sous lequel l'offre est présumée anormalement basse (70 % du moyen) */
  seuilBas: number | null;
  /** Position du prix sur l'échelle 0 → prix maximum × 1,2, en % (pour la jauge visuelle) */
  positionPct: number | null;
}

const NIVEAU: Record<StatutAlerte, NiveauAlerte> = { DEPASSEMENT: 'ROUGE', OFFRE_BASSE: 'ORANGE', CONFORME: 'VERT', HORS_MERCURIALE: 'NEUTRE' };

export function comparerPrix(prixUnitaire: number, quantite: number, article: ArticleMercuriale | undefined, utiliserMercuriale: boolean): ResultatComparaison {
  const totalSaisi = Number.isFinite(prixUnitaire) && Number.isFinite(quantite) ? Math.round(prixUnitaire * quantite) : 0;
  // Case « Utiliser la mercuriale » décochée : article non référencé, aucune alerte appliquée
  if (!utiliserMercuriale) {
    return { niveau: 'NEUTRE', statut: null, totalSaisi, ecartMoyenPct: null, seuilBas: null, positionPct: null,
      message: 'Mercuriale non utilisée : aucune alerte. Justifiez ce prix par une étude de marché ou des factures.' };
  }
  const r = verifierPrixMercuriale(prixUnitaire, article);
  if (!article) {
    return { niveau: 'NEUTRE', statut: r.statut, totalSaisi, ecartMoyenPct: null, seuilBas: null, positionPct: null, message: r.message ?? '' };
  }
  const echelle = article.prixMaximum * 1.2;
  return {
    niveau: NIVEAU[r.statut],
    statut: r.statut,
    message: r.message ?? (r.statut === 'CONFORME' ? 'Prix dans la fourchette de la mercuriale.' : ''),
    totalSaisi,
    ecartMoyenPct: Math.round(((prixUnitaire - article.prixMoyen) / article.prixMoyen) * 1000) / 10,
    seuilBas: Math.round(article.prixMoyen * SEUIL_OAB_RATIO),
    positionPct: Math.max(0, Math.min(100, (prixUnitaire / echelle) * 100)),
  };
}
