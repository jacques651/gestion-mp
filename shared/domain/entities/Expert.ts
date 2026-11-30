// Partie 6 · Expert proposé (personnel clé) et contenu de son CV
export interface DiplomeExpert { annee: string; diplome: string; etablissement: string }
export interface ExperienceExpert { periode: string; employeur: string; poste: string; missions: string; /** Étape 3 · colonne « Maître d'ouvrage » du CV du DAO */ maitreOuvrage?: string }

export interface DonneesExpert {
  nomComplet: string;
  postePropose: string;
  dateNaissance: string | null; // AAAA-MM-JJ
  nationalite: string | null;
  telephone: string | null;
  email: string | null;
  anneesExperience: number;
  langues: string | null;
  diplomes: DiplomeExpert[];
  experiences: ExperienceExpert[];
  referencesTexte: string;
  /** Partie 9 · Section « Diplôme » (copie) en fin de CV. */
  inclureDiplome?: boolean;
  /** Partie 9 · L'utilisateur a vérifié les années signalées et ignore l'avertissement. */
  ignorerAlertes?: boolean;
}

export interface Expert extends DonneesExpert {
  id: number;
  entrepriseId: number;
  /** Partie 9 · Fichiers joints : CV d'origine (PDF) et diplôme (PDF ou image). */
  aUnCv?: boolean;
  aUnDiplome?: boolean;
  /** Partie 9 · Avertissements sur les années de diplôme (vide si cohérent). */
  alertes?: string[];
}

export const LIMITES_EXPERT = { nomComplet: 150, postePropose: 150, nationalite: 60, telephone: 50, email: 100, langues: 200, referencesTexte: 4000 } as const;

/** Contrôle d'un expert saisi : messages d'erreur (vide si tout va bien). */
export function validerExpert(d: Partial<DonneesExpert>): string[] {
  const p: string[] = [];
  if (typeof d.nomComplet !== 'string' || !d.nomComplet.trim()) p.push('nom obligatoire');
  if (typeof d.postePropose !== 'string' || !d.postePropose.trim()) p.push('poste proposé obligatoire');
  for (const [k, max] of Object.entries(LIMITES_EXPERT)) {
    const v = (d as Record<string, unknown>)[k];
    if (v !== undefined && v !== null && (typeof v !== 'string' || v.length > max)) p.push(`${k} (${max} caractères maximum)`);
  }
  if (d.dateNaissance && !/^\d{4}-\d{2}-\d{2}$/.test(d.dateNaissance)) p.push('date de naissance AAAA-MM-JJ');
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) p.push('email invalide');
  if (d.anneesExperience !== undefined && (!Number.isInteger(d.anneesExperience) || d.anneesExperience < 0 || d.anneesExperience > 60)) p.push("années d'expérience entre 0 et 60");
  if (d.diplomes !== undefined && (!Array.isArray(d.diplomes) || d.diplomes.length > 30)) p.push('diplômes (30 au plus)');
  if (d.experiences !== undefined && (!Array.isArray(d.experiences) || d.experiences.length > 50)) p.push('expériences (50 au plus)');
  return p;
}
