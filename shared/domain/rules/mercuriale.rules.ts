// Partie 13.3 — Contrôle des prix unitaires proposés par rapport à la mercuriale
import type { ArticleMercuriale } from '@domain/entities';

export type StatutAlerte = 'CONFORME' | 'DEPASSEMENT' | 'OFFRE_BASSE' | 'HORS_MERCURIALE';

/** Ratio sous lequel un prix est présumé anormalement bas (70 % du prix moyen). */
export const SEUIL_OAB_RATIO = 0.7;

export interface ResultatVerificationPrix {
  statut: StatutAlerte;
  message?: string;
}

/** Fonction pure : compare un prix saisi aux bornes de l'article de mercuriale. */
export function verifierPrixMercuriale(
  prixSaisi: number,
  article?: ArticleMercuriale
): ResultatVerificationPrix {
  // Article absent du référentiel : aucune comparaison possible
  if (!article) {
    return { statut: 'HORS_MERCURIALE', message: "Article hors mercuriale : prix à justifier par une étude de marché." };
  }

  // Prix invalide (nul, négatif, NaN, infini) : traité comme non conforme
  if (!Number.isFinite(prixSaisi) || prixSaisi <= 0) {
    return { statut: 'DEPASSEMENT', message: 'Prix saisi invalide : il doit être un nombre strictement positif.' };
  }

  // Dépassement du prix plafond
  if (prixSaisi > article.prixMaximum) {
    return {
      statut: 'DEPASSEMENT',
      message: `Prix supérieur au maximum de la mercuriale (${article.prixMaximum} FCFA) pour l'article ${article.codeArticle}.`,
    };
  }

  // Offre anormalement basse (< 70 % du prix moyen)
  const seuilBas = article.prixMoyen * SEUIL_OAB_RATIO;
  if (prixSaisi < seuilBas) {
    return {
      statut: 'OFFRE_BASSE',
      message: `Offre anormalement basse : prix inférieur à ${seuilBas} FCFA (70 % du prix moyen).`,
    };
  }

  return { statut: 'CONFORME', message: 'Prix conforme à la mercuriale.' };
}
