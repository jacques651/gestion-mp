// Partie 8 — Groupement d'entreprises : contrôles et consolidation des capacités (fonctions pures)

export type TypeGroupement = 'SOLIDAIRE' | 'CONJOINT';
export const TYPES_GROUPEMENT: TypeGroupement[] = ['SOLIDAIRE', 'CONJOINT'];

export interface MembreGroupementSaisi {
  ifu: string;
  raisonSociale: string;
  partTravaux: number; // en %
  chiffreAffairesMoyen: number; // FCFA, moyenne des dernières années déclarée
  materielCles: number; // nombre d'équipements clés mis à disposition
  experiencesSimilaires: number; // nombre de marchés similaires exécutés
}

export interface CapacitesConsolidees {
  nombreMembres: number;
  chiffreAffairesMoyen: number;
  materielCles: number;
  experiencesSimilaires: number;
  totalParts: number;
}

const TOLERANCE_PARTS = 0.01;

/**
 * Partie 8.1 — Règles de constitution :
 * au moins 2 membres, IFU distincts, parts strictement positives et totalisant 100 %,
 * le mandataire fait partie des membres.
 */
export function validerGroupement(type: unknown, membres: Partial<MembreGroupementSaisi>[], ifuMandataire: string): string[] {
  const p: string[] = [];
  if (!TYPES_GROUPEMENT.includes(type as TypeGroupement)) p.push('type SOLIDAIRE ou CONJOINT');
  if (!Array.isArray(membres) || membres.length < 2) return [...p, 'au moins 2 membres'];
  const ifus = membres.map((m) => String(m.ifu ?? '').trim().toUpperCase());
  if (ifus.some((i) => !i)) p.push('IFU obligatoire pour chaque membre');
  if (new Set(ifus).size !== ifus.length) p.push('un même IFU figure deux fois');
  if (membres.some((m) => !String(m.raisonSociale ?? '').trim())) p.push('raison sociale obligatoire pour chaque membre');
  membres.forEach((m, i) => {
    if (typeof m.partTravaux !== 'number' || !(m.partTravaux > 0) || m.partTravaux > 100) p.push(`part de travaux du membre ${i + 1} entre 0 et 100 %`);
    for (const k of ['chiffreAffairesMoyen', 'materielCles', 'experiencesSimilaires'] as const) {
      if (m[k] !== undefined && (typeof m[k] !== 'number' || m[k]! < 0)) p.push(`${k} du membre ${i + 1} positif ou nul`);
    }
  });
  const total = membres.reduce((s, m) => s + (Number(m.partTravaux) || 0), 0);
  if (Math.abs(total - 100) > TOLERANCE_PARTS) p.push(`le total des parts doit faire 100 % (actuellement ${Math.round(total * 100) / 100} %)`);
  if (!ifus.includes(ifuMandataire.trim().toUpperCase())) p.push('le mandataire (votre entreprise) doit être membre du groupement');
  return p;
}

/** Partie 8.3 — Capacités du groupement = somme des capacités déclarées par les membres. */
export function consoliderCapacites(membres: Pick<MembreGroupementSaisi, 'partTravaux' | 'chiffreAffairesMoyen' | 'materielCles' | 'experiencesSimilaires'>[]): CapacitesConsolidees {
  const somme = (f: (m: typeof membres[number]) => number) => membres.reduce((s, m) => s + (f(m) || 0), 0);
  return {
    nombreMembres: membres.length,
    chiffreAffairesMoyen: Math.round(somme((m) => m.chiffreAffairesMoyen)),
    materielCles: somme((m) => m.materielCles),
    experiencesSimilaires: somme((m) => m.experiencesSimilaires),
    totalParts: Math.round(somme((m) => m.partTravaux) * 100) / 100,
  };
}
