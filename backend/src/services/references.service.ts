// Partie 8 et 10 · Marchés similaires et matériel de l'entreprise (toujours filtrés par entreprise)
import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { marches, marchesSimilaires, materiels } from '@backend/db/schema';
import type { DonneesMarcheSimilaire, DonneesMateriel, Justificatif, LigneMaterielPropose, MarcheSimilaire, Materiel, MaterielExige, Appartenance } from '@domain/entities';
import { remplirTableauMateriel } from '@domain/rules/materiel.rules';
import { classerDomaine, domaineConnu } from '@domain/rules/domaines.rules';
import { supprimerFichier } from '@backend/services/fichiers.service';

const json = <T>(t: string): T[] => { try { const v = JSON.parse(t); return Array.isArray(v) ? v : []; } catch { return []; } };

// --- Partie 8 : marchés similaires ---

const versSimilaire = (l: typeof marchesSimilaires.$inferSelect): MarcheSimilaire =>
  ({ id: l.id, reference: l.reference, objet: l.objet, montant: Number(l.montant), annee: l.annee, client: l.client, domaine: l.domaine ?? classerDomaine(l.objet) });
const valeursSimilaire = (d: DonneesMarcheSimilaire) =>
  ({ reference: d.reference.trim(), objet: d.objet.trim(), montant: String(d.montant), annee: d.annee, client: d.client.trim(),
    // Domaine choisi, sinon classement automatique d'après l'objet
    domaine: d.domaine && domaineConnu(d.domaine) ? d.domaine : classerDomaine(d.objet) });

export async function listerSimilaires(entrepriseId: number): Promise<MarcheSimilaire[]> {
  return (await db.select().from(marchesSimilaires).where(eq(marchesSimilaires.entrepriseId, entrepriseId))
    .orderBy(desc(marchesSimilaires.annee), asc(marchesSimilaires.reference))).map(versSimilaire);
}
export async function creerSimilaire(entrepriseId: number, d: DonneesMarcheSimilaire): Promise<MarcheSimilaire> {
  const [l] = await db.insert(marchesSimilaires).values({ entrepriseId, ...valeursSimilaire(d) }).returning();
  return versSimilaire(l);
}
export async function majSimilaire(id: number, entrepriseId: number, d: DonneesMarcheSimilaire): Promise<MarcheSimilaire | null> {
  const [l] = await db.update(marchesSimilaires).set(valeursSimilaire(d))
    .where(and(eq(marchesSimilaires.id, id), eq(marchesSimilaires.entrepriseId, entrepriseId))).returning();
  return l ? versSimilaire(l) : null;
}
export async function supprimerSimilaire(id: number, entrepriseId: number): Promise<boolean> {
  return (await db.delete(marchesSimilaires).where(and(eq(marchesSimilaires.id, id), eq(marchesSimilaires.entrepriseId, entrepriseId))).returning()).length > 0;
}

// --- Partie 10 : matériel ---

const versMateriel = (l: typeof materiels.$inferSelect): Materiel => ({
  id: l.id, designation: l.designation, quantite: l.quantite, annee: l.annee, etat: l.etat,
  appartenance: l.appartenance as Appartenance, immatriculation: l.immatriculation, justificatifs: json<Justificatif>(l.justificatifs),
  marque: l.marque, proprietaireNom: l.proprietaireNom, proprietaireQualite: l.proprietaireQualite,
});
const valeursMateriel = (d: DonneesMateriel) => ({
  designation: d.designation.trim(), quantite: d.quantite ?? 1, annee: d.annee ?? null, etat: d.etat?.trim() || 'Bon',
  appartenance: d.appartenance ?? 'PROPRE', immatriculation: d.immatriculation?.trim() || null,
  marque: d.marque?.trim() || null, proprietaireNom: d.proprietaireNom?.trim() || null, proprietaireQualite: d.proprietaireQualite?.trim() || null,
});

export async function listerMateriels(entrepriseId: number): Promise<Materiel[]> {
  return (await db.select().from(materiels).where(eq(materiels.entrepriseId, entrepriseId)).orderBy(asc(materiels.designation))).map(versMateriel);
}
export async function getMateriel(id: number, entrepriseId: number): Promise<Materiel | null> {
  const [l] = await db.select().from(materiels).where(and(eq(materiels.id, id), eq(materiels.entrepriseId, entrepriseId)));
  return l ? versMateriel(l) : null;
}
export async function creerMateriel(entrepriseId: number, d: DonneesMateriel): Promise<Materiel> {
  const [l] = await db.insert(materiels).values({ entrepriseId, ...valeursMateriel(d) }).returning();
  return versMateriel(l);
}
export async function majMateriel(id: number, entrepriseId: number, d: DonneesMateriel): Promise<Materiel | null> {
  const [l] = await db.update(materiels).set(valeursMateriel(d)).where(and(eq(materiels.id, id), eq(materiels.entrepriseId, entrepriseId))).returning();
  return l ? versMateriel(l) : null;
}
export async function supprimerMateriel(id: number, entrepriseId: number): Promise<boolean> {
  const m = await getMateriel(id, entrepriseId);
  if (!m) return false;
  for (const j of m.justificatifs) supprimerFichier(entrepriseId, j.fichier);
  await db.delete(materiels).where(and(eq(materiels.id, id), eq(materiels.entrepriseId, entrepriseId)));
  return true;
}
/** Remplace les justificatifs (après ajout ou retrait d'une pièce). */
export async function enregistrerJustificatifs(id: number, entrepriseId: number, j: Justificatif[]): Promise<Materiel | null> {
  const [l] = await db.update(materiels).set({ justificatifs: JSON.stringify(j) })
    .where(and(eq(materiels.id, id), eq(materiels.entrepriseId, entrepriseId))).returning();
  return l ? versMateriel(l) : null;
}

/** Partie 10 · Matériel exigé par le DAO du marché, et tableau rempli avec le parc de l'entreprise. */
export async function tableauMaterielMarche(marcheId: number, entrepriseId: number): Promise<{ exige: MaterielExige[]; lignes: LigneMaterielPropose[] } | null> {
  const [m] = await db.select({ exige: marches.materielExige }).from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  if (!m) return null;
  const exige = json<MaterielExige>(m.exige);
  return { exige, lignes: remplirTableauMateriel(exige, await listerMateriels(entrepriseId)) };
}

/** Partie 10 · Saisie ou correction de la liste du matériel exigé (pour un DAO saisi à la main). */
export async function enregistrerMaterielExige(marcheId: number, entrepriseId: number, exige: MaterielExige[]): Promise<boolean> {
  const propres = exige.map((e) => ({ designation: String(e.designation ?? '').trim().slice(0, 255), quantite: Math.max(1, Math.round(Number(e.quantite) || 1)) }))
    .filter((e) => e.designation).slice(0, 50);
  const r = await db.update(marches).set({ materielExige: JSON.stringify(propres) })
    .where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId))).returning({ id: marches.id });
  return r.length > 0;
}
