// Partie 6 · Offre anormalement basse (OAB) ou anormalement élevée
// Formule des DAO DGCMEF : M = 0,6 E + 0,4 P, où E est le montant prévisionnel et P la moyenne des offres retenues.
// Borne inférieure BI = coefBas × M (0,85 en général) ; borne haute = coefHaut × M. Les coefficients exacts
// sont ceux des DPAO / DPDPx du dossier : ils restent modifiables marché par marché.

export type StatutOab = 'INCONNU' | 'ANORMALEMENT_BASSE' | 'CONFORME' | 'ANORMALEMENT_ELEVEE';

export interface AnalyseOab {
  statut: StatutOab;
  /** Moyenne pondérée M (null si E inconnu). */
  moyennePonderee: number | null;
  borneBasse: number | null;
  borneHaute: number | null;
  /** Écart de l'offre au montant prévisionnel, en % (négatif : offre inférieure). */
  ecartPrevisionnelPct: number | null;
  message: string;
}

const arrondi = (x: number) => Math.round(x);

/**
 * offre : montant de l'offre ; E : montant prévisionnel ; P : moyenne des offres (inconnue avant l'ouverture des plis :
 * on prend alors l'offre elle-même, ce qui donne une estimation et non le résultat officiel).
 */
export function analyserOab(offre: number, E: number | null | undefined, P?: number | null, coefBas = 0.85, coefHaut = 1.15): AnalyseOab {
  if (!(typeof E === 'number' && E > 0) || !(offre > 0)) {
    return { statut: 'INCONNU', moyennePonderee: null, borneBasse: null, borneHaute: null, ecartPrevisionnelPct: null,
      message: 'Renseignez le montant prévisionnel du DAO pour contrôler l’offre anormalement basse.' };
  }
  const moyenne = typeof P === 'number' && P > 0 ? P : offre;
  const M = 0.6 * E + 0.4 * moyenne;
  const borneBasse = arrondi(coefBas * M);
  const borneHaute = arrondi(coefHaut * M);
  const ecartPrevisionnelPct = Math.round(((offre - E) / E) * 1000) / 10;
  const statut: StatutOab = offre < borneBasse ? 'ANORMALEMENT_BASSE' : offre > borneHaute ? 'ANORMALEMENT_ELEVEE' : 'CONFORME';
  const message = statut === 'ANORMALEMENT_BASSE' ? 'Offre sous la borne inférieure : risque de rejet pour offre anormalement basse.'
    : statut === 'ANORMALEMENT_ELEVEE' ? 'Offre au-dessus de la borne haute : risque de rejet pour offre anormalement élevée.'
      : 'Offre comprise entre les bornes.';
  return { statut, moyennePonderee: arrondi(M), borneBasse, borneHaute, ecartPrevisionnelPct, message };
}
