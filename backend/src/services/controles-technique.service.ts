// Lot 6 · Contrôles de l'offre technique : fiches techniques par fourniture, personnel exigé par le DAO.
// Toujours filtré par marché de l'entreprise (isolation des données).
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { experts, fichesTechniques, lignesOffreFinanciere, personnelExige } from '@backend/db/schema';
import type { FicheTechnique, PosteExige } from '@domain/entities';
import { cheminFichier, supprimerFichier } from '@backend/services/fichiers.service';
import { fichierExpert } from '@backend/services/experts.service';

// --- Fiches techniques ---

export async function listerFiches(marcheId: number): Promise<FicheTechnique[]> {
  return (await db.select().from(fichesTechniques).where(eq(fichesTechniques.marcheId, marcheId)).orderBy(asc(fichesTechniques.id)))
    .map((f) => ({ id: f.id, designation: f.designation, aUneFiche: !!f.fichier, nomOrigine: f.nomOrigine }));
}

/** Ajoute des fournitures (désignations), sans doublon avec la liste existante. */
export async function ajouterFournitures(marcheId: number, designations: string[]): Promise<FicheTechnique[]> {
  const existantes = new Set((await listerFiches(marcheId)).map((f) => f.designation.toLowerCase()));
  // Sans doublon, casse ignorée (avec la liste existante et dans le lot ajouté)
  const nouvelles: string[] = [];
  for (const d of designations.map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 255)).filter(Boolean)) {
    if (existantes.has(d.toLowerCase())) continue;
    existantes.add(d.toLowerCase());
    nouvelles.push(d);
  }
  if (nouvelles.length) await db.insert(fichesTechniques).values(nouvelles.map((designation) => ({ marcheId, designation })));
  return listerFiches(marcheId);
}

/** Liste reprise des lignes du devis (une fourniture par désignation). */
export async function reprendreLignesDevis(marcheId: number): Promise<FicheTechnique[]> {
  const lignes = await db.select({ d: lignesOffreFinanciere.designationDao }).from(lignesOffreFinanciere).where(eq(lignesOffreFinanciere.marcheId, marcheId)).orderBy(asc(lignesOffreFinanciere.id));
  return ajouterFournitures(marcheId, lignes.map((l) => l.d));
}

export async function joindreFiche(marcheId: number, entrepriseId: number, id: number, fichier: string, nomOrigine: string): Promise<boolean> {
  const [f] = await db.select().from(fichesTechniques).where(and(eq(fichesTechniques.id, id), eq(fichesTechniques.marcheId, marcheId)));
  if (!f) return false;
  if (f.fichier) supprimerFichier(entrepriseId, f.fichier);
  await db.update(fichesTechniques).set({ fichier, nomOrigine }).where(eq(fichesTechniques.id, id));
  return true;
}

export async function supprimerFourniture(marcheId: number, entrepriseId: number, id: number): Promise<boolean> {
  const [f] = await db.delete(fichesTechniques).where(and(eq(fichesTechniques.id, id), eq(fichesTechniques.marcheId, marcheId))).returning();
  if (f?.fichier) supprimerFichier(entrepriseId, f.fichier);
  return !!f;
}

/** Chemin du fichier d'une fiche, ou null. */
export async function cheminFiche(marcheId: number, entrepriseId: number, id: number): Promise<{ chemin: string; nom: string } | null> {
  const [f] = await db.select().from(fichesTechniques).where(and(eq(fichesTechniques.id, id), eq(fichesTechniques.marcheId, marcheId)));
  const c = cheminFichier(entrepriseId, f?.fichier);
  return c ? { chemin: c, nom: f!.nomOrigine || f!.fichier! } : null;
}

/** Fiches dans l'ordre, avec leur chemin (null si manquante), pour le dossier final. */
export async function fichesPourDossier(marcheId: number, entrepriseId: number): Promise<{ designation: string; chemin: string | null }[]> {
  return (await db.select().from(fichesTechniques).where(eq(fichesTechniques.marcheId, marcheId)).orderBy(asc(fichesTechniques.id)))
    .map((f) => ({ designation: f.designation, chemin: cheminFichier(entrepriseId, f.fichier) }));
}

// --- Personnel exigé ---

export async function listerPostes(marcheId: number, entrepriseId: number): Promise<PosteExige[]> {
  const lignes = await db.select({ id: personnelExige.id, poste: personnelExige.poste, qualification: personnelExige.qualification, expertId: personnelExige.expertId, nom: experts.nomComplet, entreprise: experts.entrepriseId })
    .from(personnelExige).leftJoin(experts, eq(personnelExige.expertId, experts.id)).where(eq(personnelExige.marcheId, marcheId)).orderBy(asc(personnelExige.id));
  const r: PosteExige[] = [];
  for (const l of lignes) {
    // Un expert d'une autre entreprise n'est jamais exposé
    const affecte = l.expertId !== null && l.entreprise === entrepriseId;
    r.push({ id: l.id, poste: l.poste, qualification: l.qualification, expertId: affecte ? l.expertId : null, expertNom: affecte ? l.nom : null,
      expertADiplome: affecte ? !!cheminFichier(entrepriseId, await fichierExpert(l.expertId!, entrepriseId, 'diplome')) : false });
  }
  return r;
}

export async function ajouterPoste(marcheId: number, poste: string, qualification: string | null): Promise<void> {
  await db.insert(personnelExige).values({ marcheId, poste: poste.trim().slice(0, 150), qualification: qualification?.trim().slice(0, 255) || null });
}

/** Affecte un expert (de l'entreprise) au poste ; null retire l'affectation. */
export async function affecterExpert(marcheId: number, entrepriseId: number, id: number, expertId: number | null): Promise<boolean> {
  if (expertId !== null) {
    const [x] = await db.select({ id: experts.id }).from(experts).where(and(eq(experts.id, expertId), eq(experts.entrepriseId, entrepriseId)));
    if (!x) return false;
  }
  return (await db.update(personnelExige).set({ expertId }).where(and(eq(personnelExige.id, id), eq(personnelExige.marcheId, marcheId))).returning()).length > 0;
}

export async function supprimerPoste(marcheId: number, id: number): Promise<boolean> {
  return (await db.delete(personnelExige).where(and(eq(personnelExige.id, id), eq(personnelExige.marcheId, marcheId))).returning()).length > 0;
}
