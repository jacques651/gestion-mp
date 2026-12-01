// Tableau de bord · statistiques par type de procédure, taux de réussite et projets en cours (progression, échéance)
import { TYPES_PROCEDURE, type TypeProcedure } from '@domain/rules/procedure.rules';

/** Statuts d'un projet (soumission). */
export const STATUTS_PROJET = ['BROUILLON', 'DEPOSE', 'ATTRIBUE', 'NON_RETENU', 'ABANDONNE'] as const;
export type StatutProjet = (typeof STATUTS_PROJET)[number];
export const LIBELLES_STATUT: Record<StatutProjet, string> = {
  BROUILLON: 'En cours de montage', DEPOSE: 'Déposé', ATTRIBUE: 'Attribué', NON_RETENU: 'Non retenu', ABANDONNE: 'Abandonné',
};
export const statutProjet = (s: string | null | undefined): StatutProjet => ((STATUTS_PROJET as readonly string[]).includes(s ?? '') ? s as StatutProjet : 'BROUILLON');

interface ProjetResume { id: number; typeProcedure?: string | null; statutSoumission: string | null; dateLimiteDepot: string | null }

export interface StatistiquesProjets {
  total: number;
  parProcedure: { procedure: TypeProcedure | null; nombre: number }[];
  enCours: number; deposes: number; attribues: number; nonRetenus: number;
  /** Attribués / (attribués + non retenus), en %, null si aucun résultat connu. */
  tauxReussite: number | null;
}

export function statistiquesProjets(projets: ProjetResume[]): StatistiquesProjets {
  const compte = (s: StatutProjet) => projets.filter((p) => statutProjet(p.statutSoumission) === s).length;
  const parProcedure = [...TYPES_PROCEDURE, null].map((t) => ({ procedure: t, nombre: projets.filter((p) => (p.typeProcedure ?? null) === t).length }))
    .filter((x) => x.nombre > 0 || x.procedure !== null);
  const attribues = compte('ATTRIBUE');
  const nonRetenus = compte('NON_RETENU');
  return { total: projets.length, parProcedure, enCours: compte('BROUILLON'), deposes: compte('DEPOSE'), attribues, nonRetenus,
    tauxReussite: attribues + nonRetenus ? Math.round((attribues / (attribues + nonRetenus)) * 100) : null };
}

/** Jours restants avant le dépôt (négatif : dépassé ; null : date non renseignée). */
export function joursRestants(dateLimite: string | null, maintenant = new Date()): number | null {
  if (!dateLimite) return null;
  const j = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((j(new Date(dateLimite)) - j(maintenant)) / 86_400_000);
}

/** Projets en montage, triés par date de dépôt (les plus proches d'abord, sans date à la fin). */
export function projetsEnCours<T extends ProjetResume>(projets: T[]): T[] {
  return projets.filter((p) => statutProjet(p.statutSoumission) === 'BROUILLON')
    .sort((a, b) => (a.dateLimiteDepot ?? '9999').localeCompare(b.dateLimiteDepot ?? '9999'));
}
