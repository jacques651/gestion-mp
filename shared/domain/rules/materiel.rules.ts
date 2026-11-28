// Partie 10 · Remplissage automatique du tableau du matériel exigé par le DAO avec le matériel de l'entreprise
import { LIBELLES_APPARTENANCE, type LigneMaterielPropose, type Materiel, type MaterielExige } from '@domain/entities/References';

const MOTS_VIDES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'et', 'ou', 'en', 'a', 'au', 'aux', 'pour', 'avec', 'd', 'l', 'capacite', 'minimum', 'lot', 'petit', 'petits']);
const mots = (s: string) => new Set(s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((m) => m.length > 2 && !MOTS_VIDES.has(m))
  // Pluriels simples : « camions » rejoint « camion », « bennes » rejoint « benne »
  .map((m) => m.replace(/(s|x)$/, '')));

/** Score de ressemblance : nombre de mots significatifs communs. */
export function ressemblance(a: string, b: string): number {
  const x = mots(a);
  let n = 0;
  for (const m of mots(b)) if (x.has(m)) n++;
  return n;
}

/** Âge et état au format du DAO : « 5 ans · Bon » (l'année de référence est l'année en cours). */
export function ageEtat(m: Pick<Materiel, 'annee' | 'etat'>, anneeCourante = new Date().getFullYear()): string {
  const age = m.annee ? `${Math.max(0, anneeCourante - m.annee)} an${anneeCourante - m.annee > 1 ? 's' : ''}` : 'Âge non précisé';
  return `${age} · ${m.etat}`;
}

/**
 * Pour chaque matériel exigé, le matériel de l'entreprise le plus ressemblant (au moins un mot commun),
 * chaque matériel n'étant utilisé qu'une fois. Ligne marquée « manque » si rien ne correspond ou si la quantité est insuffisante.
 */
export function remplirTableauMateriel(exige: MaterielExige[], parc: Materiel[], anneeCourante = new Date().getFullYear()): LigneMaterielPropose[] {
  const utilises = new Set<number>();
  return exige.map((e, i) => {
    let meilleur: { m: Materiel; score: number } | null = null;
    for (const m of parc) {
      if (utilises.has(m.id)) continue;
      const score = ressemblance(e.designation, m.designation);
      if (score > 0 && (!meilleur || score > meilleur.score)) meilleur = { m, score };
    }
    const m = meilleur?.m ?? null;
    if (m) utilises.add(m.id);
    return {
      numero: i + 1, exige: e.designation, quantiteExigee: e.quantite, materiel: m,
      description: m ? `${m.designation}${m.immatriculation ? ` (${m.immatriculation})` : ''}` : 'À compléter',
      quantite: m?.quantite ?? 0,
      ageEtat: m ? ageEtat(m, anneeCourante) : '',
      appartenance: m ? LIBELLES_APPARTENANCE[m.appartenance] : '',
      manque: !m || m.quantite < e.quantite,
    };
  });
}
