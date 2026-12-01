// Partie 8 et 10 · Marchés similaires (références) et matériel de l'entreprise

/** domaine : code du domaine (DOMAINES), déduit automatiquement de l'objet s'il n'est pas choisi. */
export interface MarcheSimilaire { id: number; reference: string; objet: string; montant: number; annee: number; client: string; domaine?: string }
export type DonneesMarcheSimilaire = Omit<MarcheSimilaire, 'id'>;

export function validerMarcheSimilaire(d: Partial<DonneesMarcheSimilaire>, anneeCourante = new Date().getFullYear()): string[] {
  const p: string[] = [];
  if (typeof d.reference !== 'string' || !d.reference.trim()) p.push('référence obligatoire');
  else if (d.reference.length > 150) p.push('référence (150 caractères maximum)');
  if (typeof d.objet !== 'string' || !d.objet.trim()) p.push('objet obligatoire');
  if (typeof d.client !== 'string' || !d.client.trim()) p.push('client obligatoire');
  else if (d.client.length > 255) p.push('client (255 caractères maximum)');
  if (typeof d.montant !== 'number' || !(d.montant > 0) || d.montant >= 1e13) p.push('montant positif');
  if (!Number.isInteger(d.annee) || d.annee! < 1980 || d.annee! > anneeCourante) p.push(`année entre 1980 et ${anneeCourante}`);
  return p;
}

export const TYPES_JUSTIFICATIF = ['FACTURE', 'CARTE_GRISE', 'MISE_A_DISPOSITION'] as const;
export type TypeJustificatif = (typeof TYPES_JUSTIFICATIF)[number];
export const LIBELLES_JUSTIFICATIF: Record<TypeJustificatif, string> = { FACTURE: 'Facture', CARTE_GRISE: 'Carte grise', MISE_A_DISPOSITION: 'Mise à disposition' };
export const APPARTENANCES = ['PROPRE', 'LOCATION', 'MISE_A_DISPOSITION'] as const;
export type Appartenance = (typeof APPARTENANCES)[number];
export const LIBELLES_APPARTENANCE: Record<Appartenance, string> = { PROPRE: 'En propriété', LOCATION: 'Location', MISE_A_DISPOSITION: 'Mise à disposition' };

export interface Justificatif { type: TypeJustificatif; fichier: string; nomOrigine: string }
export interface Materiel {
  id: number; designation: string; quantite: number; annee: number | null; etat: string;
  appartenance: Appartenance; immatriculation: string | null; justificatifs: Justificatif[];
  /** Dossier modèle · marque, propriétaire et sa qualité (« Gérant de X, 10 BP …, Tél … ») pour l'attestation de mise à disposition */
  marque?: string | null; proprietaireNom?: string | null; proprietaireQualite?: string | null;
}
export type DonneesMateriel = Omit<Materiel, 'id' | 'justificatifs'>;

export function validerMateriel(d: Partial<DonneesMateriel>, anneeCourante = new Date().getFullYear()): string[] {
  const p: string[] = [];
  if (typeof d.designation !== 'string' || !d.designation.trim()) p.push('désignation obligatoire');
  else if (d.designation.length > 255) p.push('désignation (255 caractères maximum)');
  if (d.quantite !== undefined && (!Number.isInteger(d.quantite) || d.quantite < 1 || d.quantite > 1000)) p.push('quantité entre 1 et 1000');
  if (d.annee !== undefined && d.annee !== null && (!Number.isInteger(d.annee) || d.annee < 1950 || d.annee > anneeCourante)) p.push(`année entre 1950 et ${anneeCourante}`);
  if (d.appartenance !== undefined && !(APPARTENANCES as readonly string[]).includes(d.appartenance)) p.push('appartenance invalide');
  if (d.etat !== undefined && (typeof d.etat !== 'string' || d.etat.length > 50)) p.push('état (50 caractères maximum)');
  for (const [k, n] of [['marque', 80], ['proprietaireNom', 150], ['proprietaireQualite', 300]] as const) {
    const v = d[k];
    if (v !== undefined && v !== null && (typeof v !== 'string' || v.length > n)) p.push(`${k} (${n} caractères maximum)`);
  }
  return p;
}

/** Matériel exigé par le DAO (tableau « Type et caractéristiques du matériel / Nombre minimum requis »). */
export interface MaterielExige { designation: string; quantite: number }

/** Ligne du tableau du matériel proposé, au format du DAO. */
export interface LigneMaterielPropose {
  numero: number; exige: string; quantiteExigee: number;
  materiel: Materiel | null; description: string; quantite: number; ageEtat: string; appartenance: string; manque: boolean;
}

/** Lot 6 · Fourniture du marché et sa fiche technique (aUneFiche : fichier joint). */
export interface FicheTechnique { id: number; designation: string; aUneFiche: boolean; nomOrigine: string | null }
/** Lot 6 · Poste exigé par le DAO et expert affecté (null : poste non pourvu). */
export interface PosteExige { id: number; poste: string; qualification: string | null; expertId: number | null; expertNom: string | null; expertADiplome: boolean }
