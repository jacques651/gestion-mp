// Partie 5 (refonte) · Filtres de la page Soumissions : statut, type de marché, échéance, autorité contractante

export type TypeMarche = 'TRAVAUX' | 'FOURNITURES' | 'SERVICES';
export type Echeance = 'URGENT' | 'A_VENIR' | 'DEPASSEE';

/** Type déduit de l'objet du marché (mots usuels des DAO burkinabè) ; Travaux par défaut pour les constructions. */
export function typeMarche(objet: string): TypeMarche {
  const o = objet.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/\b(travaux|construction|rehabilitation|refection|amenagement|realisation|forage|bitumage|ouvrage|batiment)/.test(o)) return 'TRAVAUX';
  if (/\b(fourniture|acquisition|achat|livraison|equipement|materiel|mobilier|vivres|consommables)/.test(o)) return 'FOURNITURES';
  return 'SERVICES';
}

/** Urgent : date limite dans 7 jours au plus ; à venir : plus tard ; dépassée : passée. */
export function echeance(dateLimiteIso: string | null, maintenant = new Date(), joursUrgent = 7): Echeance {
  // Date limite non renseignée : marché à venir (aucune urgence calculable)
  if (!dateLimiteIso) return 'A_VENIR';
  const ecart = new Date(dateLimiteIso).getTime() - maintenant.getTime();
  if (ecart < 0) return 'DEPASSEE';
  return ecart <= joursUrgent * 86_400_000 ? 'URGENT' : 'A_VENIR';
}

export interface FiltresSoumissions { statut?: string; type?: TypeMarche | ''; echeance?: Echeance | ''; autorite?: string }

/** Marchés qui respectent tous les filtres renseignés (un filtre vide ne filtre rien). */
export function filtrerSoumissions<T extends { statutSoumission: string | null; objetMarche: string; dateLimiteDepot: string | null; autoriteContractante: string }>(
  marches: T[], f: FiltresSoumissions, maintenant = new Date(),
): T[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return marches.filter((m) =>
    (!f.statut || (m.statutSoumission ?? 'BROUILLON') === f.statut)
    && (!f.type || typeMarche(m.objetMarche) === f.type)
    && (!f.echeance || echeance(m.dateLimiteDepot, maintenant) === f.echeance)
    && (!f.autorite || norm(m.autoriteContractante) === norm(f.autorite)));
}
