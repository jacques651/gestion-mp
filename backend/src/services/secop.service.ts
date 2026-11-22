// Partie 7 — Entreprises et pièces SECOP (stockage PGlite + fichiers PDF dans data/pieces)
import path from 'node:path';
import fs from 'node:fs/promises';
import { and, asc, eq } from 'drizzle-orm';
import { db, dossierData } from '@backend/db/index';
import { entreprises, piecesSecop, type PieceSecop } from '@backend/db/schema';
import type { EntrepriseResume, PieceSecopVue, TypePiece } from '@domain/entities';
import { aujourdhuiISO, calculerStatutPiece } from '@domain/rules/secop.rules';

export const dossierPieces = path.resolve(dossierData, 'pieces');

/** Vue d'une pièce avec statut recalculé à la date du jour (jamais figé en base). */
function versVue(p: PieceSecop): PieceSecopVue {
  const { statut, joursRestants } = calculerStatutPiece(p.dateExpiration, aujourdhuiISO());
  return {
    id: p.id,
    entrepriseId: p.entrepriseId,
    typePiece: p.typePiece as TypePiece,
    numeroAttestation: p.numeroAttestation,
    dateDelivrance: p.dateDelivrance,
    dateExpiration: p.dateExpiration,
    aUnFichier: !!p.fichierPdfPath,
    statut,
    joursRestants,
  };
}

/** Partie 22 — Liste restreinte à l'entreprise de l'utilisateur connecté. */
export async function listerEntreprises(entrepriseId: number): Promise<EntrepriseResume[]> {
  return db.select({
    id: entreprises.id, raisonSociale: entreprises.raisonSociale, ifu: entreprises.ifu, rccm: entreprises.rccm,
    regimeImposition: entreprises.regimeImposition, statutJeunePme: entreprises.statutJeunePme,
  }).from(entreprises).where(eq(entreprises.id, entrepriseId)).orderBy(asc(entreprises.raisonSociale));
}

export async function creerEntreprise(e: Omit<EntrepriseResume, 'id'>): Promise<EntrepriseResume> {
  const [cree] = await db.insert(entreprises).values(e).returning();
  return cree;
}

export async function entrepriseExiste(id: number): Promise<boolean> {
  const [e] = await db.select({ id: entreprises.id }).from(entreprises).where(eq(entreprises.id, id));
  return !!e;
}

export async function listerPieces(entrepriseId: number): Promise<PieceSecopVue[]> {
  const lignes = await db.select().from(piecesSecop)
    .where(eq(piecesSecop.entrepriseId, entrepriseId))
    .orderBy(asc(piecesSecop.typePiece), asc(piecesSecop.dateExpiration));
  return lignes.map(versVue);
}

export async function ajouterPiece(
  entrepriseId: number,
  p: { typePiece: TypePiece; numeroAttestation?: string; dateDelivrance?: string; dateExpiration: string },
  pdf?: Buffer
): Promise<PieceSecopVue> {
  const [cree] = await db.insert(piecesSecop).values({
    entrepriseId,
    typePiece: p.typePiece,
    numeroAttestation: p.numeroAttestation || null,
    dateDelivrance: p.dateDelivrance || null,
    dateExpiration: p.dateExpiration,
  }).returning();

  if (pdf) {
    // Nom de fichier maîtrisé par le serveur (jamais celui envoyé par le client)
    await fs.mkdir(dossierPieces, { recursive: true });
    const nom = `piece-${cree.id}.pdf`;
    await fs.writeFile(path.join(dossierPieces, nom), pdf);
    const [maj] = await db.update(piecesSecop).set({ fichierPdfPath: nom }).where(eq(piecesSecop.id, cree.id)).returning();
    return versVue(maj);
  }
  return versVue(cree);
}

/** Suppression limitée aux pièces de l'entreprise de l'utilisateur. */
export async function supprimerPiece(id: number, entrepriseId: number): Promise<boolean> {
  const [supprimee] = await db.delete(piecesSecop)
    .where(and(eq(piecesSecop.id, id), eq(piecesSecop.entrepriseId, entrepriseId))).returning();
  if (!supprimee) return false;
  if (supprimee.fichierPdfPath) await fs.rm(path.join(dossierPieces, supprimee.fichierPdfPath), { force: true });
  return true;
}

export async function cheminFichierPiece(id: number, entrepriseId: number): Promise<string | null> {
  const [p] = await db.select({ f: piecesSecop.fichierPdfPath }).from(piecesSecop)
    .where(and(eq(piecesSecop.id, id), eq(piecesSecop.entrepriseId, entrepriseId)));
  return p?.f ? path.join(dossierPieces, path.basename(p.f)) : null;
}
