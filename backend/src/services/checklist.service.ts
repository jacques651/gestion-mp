// Étape 1 · Checklist du dossier : rassemble les données d'un marché (isolées par entreprise) et calcule le statut de chaque pièce
import { dateReference } from '@domain/utils/texte';
import fs from 'node:fs';
import { and, count, eq, isNull, or } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { groupements, lignesOffreFinanciere, marches, piecesDossier } from '@backend/db/schema';
import { natureEffective, type ContexteProjet, type TypeProcedure } from '@domain/rules/procedure.rules';
import { evaluerDossier, PIECES_DOSSIER, type ChecklistDossier, type CompletudeMarche, type SaisiePiece } from '@domain/rules/dossier.rules';
import { getMarcheById } from '@backend/services/marche.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { listerExperts } from '@backend/services/experts.service';
import { listerSimilaires, tableauMaterielMarche } from '@backend/services/references.service';
import { cheminFichier, supprimerFichier } from '@backend/services/fichiers.service';
import { listerFiches, listerPostes } from '@backend/services/controles-technique.service';

const codesConnus = new Set(PIECES_DOSSIER.map((p) => p.code));
export const pieceConnue = (code: string) => codesConnus.has(code);

/** Checklist d'un marché de l'entreprise, ou null si le marché n'existe pas pour elle. */
export async function checklistMarche(marcheId: number, entrepriseId: number): Promise<ChecklistDossier | null> {
  const detail = await getMarcheById(marcheId, entrepriseId);
  const entreprise = await getEntreprise(entrepriseId);
  if (!detail || !entreprise) return null;
  const [[{ nombre }], [{ sansPrix }]] = await Promise.all([
    db.select({ nombre: count() }).from(lignesOffreFinanciere).where(eq(lignesOffreFinanciere.marcheId, marcheId)),
    db.select({ sansPrix: count() }).from(lignesOffreFinanciere).where(and(eq(lignesOffreFinanciere.marcheId, marcheId),
      or(isNull(lignesOffreFinanciere.prixUnitaireProposeHt), eq(lignesOffreFinanciere.prixUnitaireProposeHt, '0')))),
  ]);
  const experts = await listerExperts(entrepriseId);
  const materiel = await tableauMaterielMarche(marcheId, entrepriseId);
  const saisies = (await db.select().from(piecesDossier).where(eq(piecesDossier.marcheId, marcheId)))
    .map((s) => ({ code: s.code, statut: s.statut as SaisiePiece['statut'], nomOrigine: s.nomOrigine, dateExpiration: s.dateExpiration, motif: s.motif }));
  // Lot 6 · Fiches techniques par fourniture et postes exigés par le DAO
  const fiches = await listerFiches(marcheId);
  const postes = await listerPostes(marcheId, entrepriseId);
  return evaluerDossier({
    dateLimite: dateReference(detail.marche.dateLimiteDepot),
    entreprise: { ifu: entreprise.ifu, adresse: entreprise.adresse, telephone: entreprise.telephone, email: entreprise.email, rccm: entreprise.rccm, qualiteSignataire: entreprise.qualiteSignataire,
      anneeEnregistrement: entreprise.anneeEnregistrement ? String(entreprise.anneeEnregistrement) : null, signataireNom: entreprise.signataireNom ?? null,
      mandataireNom: entreprise.mandataireNom ?? null },
    delaiJours: detail.marche.delaiExecutionJours ?? null,
    dateDemarrage: detail.marche.dateDemarrage ?? null,
    dao: !!detail.marche.daoNomOrigine,
    secop: { manquantes: detail.verification?.piecesManquantes ?? [], expirees: detail.verification?.piecesExpirees ?? [] },
    lignes: { nombre, sansPrix },
    experts: { nombre: experts.length, sansDiplome: experts.filter((x) => !x.aUnDiplome).length, alertesNonIgnorees: experts.filter((x) => (x.alertes?.length ?? 0) > 0 && !x.ignorerAlertes).length },
    materiel: {
      exige: materiel?.exige.length ?? 0,
      manques: materiel?.lignes.filter((l) => l.manque).length ?? 0,
      sansJustificatif: materiel?.lignes.filter((l) => l.materiel && !l.materiel.justificatifs.length).length ?? 0,
      manquesNoms: materiel?.lignes.filter((l) => l.manque).map((l) => l.exige) ?? [],
      sansJustificatifNoms: materiel?.lignes.filter((l) => l.materiel && !l.materiel.justificatifs.length).map((l) => l.materiel!.designation) ?? [],
    },
    fiches: { articles: fiches.length, sansFiche: fiches.filter((f) => !f.aUneFiche).map((f) => f.designation) },
    postes: { nombre: postes.length, nonPourvus: postes.filter((x) => !x.expertId).map((x) => x.poste),
      sansDiplome: postes.filter((x) => x.expertId && !x.expertADiplome).map((x) => `${x.expertNom} (${x.poste})`) },
    references: (await listerSimilaires(entrepriseId)).length,
    saisies,
    contexte: await contexteProjet(marcheId, detail.marche),
  });
}

/** Projet · type de procédure, nature (choisie ou déduite de l'objet) et groupement du marché. */
export async function contexteProjet(marcheId: number, m: { typeProcedure?: string | null; natureMarche?: string | null; objetMarche: string }): Promise<ContexteProjet> {
  const [g] = await db.select({ id: groupements.id }).from(groupements).where(eq(groupements.marcheId, marcheId)).limit(1);
  return { procedure: (m.typeProcedure as TypeProcedure | null) ?? null, nature: natureEffective(m.natureMarche, m.objetMarche), groupement: !!g };
}

/** Complétude de tous les marchés de l'entreprise (page Soumissions, tableau de bord). */
export async function completudeMarches(entrepriseId: number): Promise<CompletudeMarche[]> {
  const liste = await db.select({ id: marches.id }).from(marches).where(eq(marches.entrepriseId, entrepriseId));
  const r: CompletudeMarche[] = [];
  for (const m of liste) {
    const c = await checklistMarche(m.id, entrepriseId);
    if (c) r.push({ marcheId: m.id, pourcentage: c.pourcentage, aCompleter: c.aCompleter, complet: c.complet });
  }
  return r;
}

/** Enregistre le choix pour une pièce (« NÉANT », non exigée, jointe) ; un fichier remplacé est supprimé. */
export async function enregistrerSaisie(marcheId: number, entrepriseId: number, code: string, v: { statut: SaisiePiece['statut']; fichier?: string | null; nomOrigine?: string | null; dateExpiration?: string | null; motif?: string | null }): Promise<void> {
  const [ancien] = await db.select().from(piecesDossier).where(and(eq(piecesDossier.marcheId, marcheId), eq(piecesDossier.code, code)));
  if (ancien?.fichier && ancien.fichier !== v.fichier && v.fichier !== undefined) supprimerFichier(entrepriseId, ancien.fichier);
  const valeurs = {
    statut: v.statut,
    fichier: v.fichier === undefined ? ancien?.fichier ?? null : v.fichier,
    nomOrigine: v.nomOrigine === undefined ? ancien?.nomOrigine ?? null : v.nomOrigine,
    dateExpiration: v.dateExpiration === undefined ? ancien?.dateExpiration ?? null : v.dateExpiration,
    motif: v.motif === undefined ? ancien?.motif ?? null : v.motif,
  };
  await db.insert(piecesDossier).values({ marcheId, code, ...valeurs })
    .onConflictDoUpdate({ target: [piecesDossier.marcheId, piecesDossier.code], set: valeurs });
}

/** Retire le choix (la pièce redevient « à compléter ») et son fichier. */
export async function annulerSaisie(marcheId: number, entrepriseId: number, code: string): Promise<void> {
  const [ancien] = await db.select().from(piecesDossier).where(and(eq(piecesDossier.marcheId, marcheId), eq(piecesDossier.code, code)));
  if (ancien?.fichier) supprimerFichier(entrepriseId, ancien.fichier);
  await db.delete(piecesDossier).where(and(eq(piecesDossier.marcheId, marcheId), eq(piecesDossier.code, code)));
}

/** Fichier joint d'une pièce (contenu), ou null. */
export async function fichierPiece(marcheId: number, entrepriseId: number, code: string): Promise<{ contenu: Buffer; nom: string } | null> {
  const [p] = await db.select().from(piecesDossier).where(and(eq(piecesDossier.marcheId, marcheId), eq(piecesDossier.code, code)));
  const f = cheminFichier(entrepriseId, p?.fichier);
  return f ? { contenu: fs.readFileSync(f), nom: p!.nomOrigine || p!.fichier! } : null;
}

/** Toutes les pièces jointes d'un marché (pour le ZIP). */
export async function piecesJointesMarche(marcheId: number, entrepriseId: number): Promise<{ code: string; chemin: string; nomOrigine: string | null }[]> {
  const lignes = await db.select().from(piecesDossier).where(and(eq(piecesDossier.marcheId, marcheId), eq(piecesDossier.statut, 'JOINTE')));
  return lignes.flatMap((p) => { const c = cheminFichier(entrepriseId, p.fichier); return c ? [{ code: p.code, chemin: c, nomOrigine: p.nomOrigine }] : []; });
}
