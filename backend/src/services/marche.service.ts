// Partie 8 — Marchés publics et vérification automatique du dossier SECOP
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { entreprises, marches, piecesSecop } from '@backend/db/schema';
import type { MarcheVue, NouveauMarcheData, ParametresMarcheData, PieceSecopVue, TypePiece } from '@domain/entities';
import { verifierDossier, type VerificationDossier } from '@domain/rules/secop.rules';
import { listerPieces } from '@backend/services/secop.service';
import { cheminFichier } from '@backend/services/fichiers.service';
import { dateReference } from '@domain/utils/texte';
import { rattacherDao } from '@backend/services/historique-fichiers.service';
import { versionEnVigueur } from '@backend/services/mercuriale.service';
import { NATURES_MARCHE, TYPES_PROCEDURE } from '@domain/rules/procedure.rules';
import { STATUTS_PROJET } from '@domain/rules/tableau-bord.rules';

const colonnes = {
  id: marches.id,
  entrepriseId: marches.entrepriseId,
  entrepriseNom: entreprises.raisonSociale,
  numeroDao: marches.numeroDao,
  autoriteContractante: marches.autoriteContractante,
  objetMarche: marches.objetMarche,
  epicentreExecution: marches.epicentreExecution,
  dateLimiteDepot: marches.dateLimiteDepot,
  montantCautionExige: marches.montantCautionExige,
  statutSoumission: marches.statutSoumission,
  nomPrm: marches.nomPrm,
  utiliserMercuriale: marches.utiliserMercuriale,
  montantPrevisionnelHT: marches.montantPrevisionnelHt,
  lot: marches.lot,
  sourceFinancement: marches.sourceFinancement,
  coefOabBas: marches.coefOabBas,
  coefOabHaut: marches.coefOabHaut,
  delaiExecutionJours: marches.delaiExecutionJours,
  typeProcedure: marches.typeProcedure, procedureAutre: marches.procedureAutre, natureMarche: marches.natureMarche,
  dateDemarrage: marches.dateDemarrage,
  mercurialeVersionId: marches.mercurialeVersionId,
  daoNomOrigine: marches.daoNomOrigine,
};

type Ligne = { [K in keyof typeof colonnes]: unknown };
function versVue(l: Ligne): MarcheVue {
  return {
    ...(l as Omit<MarcheVue, 'dateLimiteDepot' | 'montantCautionExige' | 'montantPrevisionnelHT' | 'coefOabBas' | 'coefOabHaut'>),
    dateLimiteDepot: l.dateLimiteDepot ? (l.dateLimiteDepot as Date).toISOString() : null,
    montantCautionExige: Number(l.montantCautionExige),
    montantPrevisionnelHT: l.montantPrevisionnelHT == null ? null : Number(l.montantPrevisionnelHT),
    coefOabBas: Number(l.coefOabBas ?? 0.85),
    coefOabHaut: Number(l.coefOabHaut ?? 1.15),
  };
}

// Partie 3.1 du manuel (conformité) · Longueurs maximales des colonnes texte du marché
export const LONGUEURS_MAX = { numeroDao: 100, autoriteContractante: 255, nomPrm: 255 } as const;

/** Coupe proprement à « max » caractères : sur une fin de mot si possible, espaces superflus retirés. */
export function tronquerTexte(v: string, max: number): string {
  const t = v.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const coupe = t.slice(0, max);
  const espace = coupe.lastIndexOf(' ');
  return (espace > max * 0.6 ? coupe.slice(0, espace) : coupe).replace(/[\s,;:.·-]+$/, '');
}

/**
 * Partie 3.1 du manuel (conformité) · Un texte extrait d'un DAO (paragraphe entier) peut dépasser la colonne :
 * il est tronqué automatiquement, avec un avertissement dans le journal du serveur.
 */
export function tronquerChampsMarche<T extends Partial<NouveauMarcheData>>(d: T, journal?: { warn(o: object, m: string): void }): T {
  for (const [k, max] of Object.entries(LONGUEURS_MAX) as [keyof typeof LONGUEURS_MAX, number][]) {
    const v = d[k];
    if (typeof v !== 'string') continue;
    const court = tronquerTexte(v, max);
    if (court.length < v.trim().length && v.replace(/\s+/g, ' ').trim().length > max) {
      journal?.warn({ champ: k, longueurInitiale: v.length, max }, `Champ ${k} tronqué à ${max} caractères`);
    }
    (d as Record<string, unknown>)[k] = court;
  }
  return d;
}

/** Contrôles métier : date limite future, caution positive, champs obligatoires. */
export function validerMarche(d: Partial<NouveauMarcheData>, maintenant = new Date()): string[] {
  const p: string[] = [];
  for (const k of ['numeroDao', 'autoriteContractante', 'objetMarche', 'epicentreExecution'] as const) {
    if (typeof d[k] !== 'string' || !d[k]!.trim()) p.push(`${k} obligatoire`);
  }
  // Partie 3.1 du manuel (conformité) · Longueurs maximales des colonnes : un texte extrait d'un DAO peut les dépasser
  const LONGUEURS = { numeroDao: 100, autoriteContractante: 255, epicentreExecution: 50, nomPrm: 255 } as const;
  for (const [k, max] of Object.entries(LONGUEURS) as [keyof typeof LONGUEURS, number][]) {
    const v = d[k];
    if (typeof v === 'string' && v.trim().length > max) p.push(`${k} trop long (${max} caractères maximum)`);
  }
  p.push(...validerProjet(d));
  // Date limite facultative : contrôlée seulement si elle est saisie
  if (d.dateLimiteDepot) {
    const date = new Date(String(d.dateLimiteDepot));
    if (Number.isNaN(date.getTime())) p.push('dateLimiteDepot invalide');
    else if (date.getTime() <= maintenant.getTime()) p.push('la date limite de dépôt doit être dans le futur');
  }
  if (typeof d.montantCautionExige !== 'number' || !(d.montantCautionExige > 0)) p.push('le montant de la caution doit être positif');
  else if (d.montantCautionExige >= 1e13) p.push('le montant de la caution est trop élevé');
  return p;
}

/** Le marché est toujours rattaché à l'entreprise de l'utilisateur (valeur du client ignorée). */
export async function creerMarche(d: NouveauMarcheData, entrepriseId: number): Promise<MarcheVue> {
  const [cree] = await db.insert(marches).values({
    entrepriseId,
    numeroDao: d.numeroDao.trim(),
    autoriteContractante: d.autoriteContractante.trim(),
    objetMarche: d.objetMarche.trim(),
    epicentreExecution: d.epicentreExecution.trim().toUpperCase(),
    dateLimiteDepot: d.dateLimiteDepot ? new Date(d.dateLimiteDepot) : null,
    montantCautionExige: String(d.montantCautionExige),
    nomPrm: d.nomPrm?.trim() || null,
    utiliserMercuriale: d.utiliserMercuriale !== false,
    montantPrevisionnelHt: typeof d.montantPrevisionnelHT === 'number' && d.montantPrevisionnelHT > 0 ? String(d.montantPrevisionnelHT) : null,
    lot: d.lot?.trim().slice(0, 255) || null,
    sourceFinancement: d.sourceFinancement?.trim().slice(0, 255) || null,
    // Archives · DAO d'origine, seulement s'il appartient bien aux fichiers de l'entreprise
    daoFichier: d.fichierDao && cheminFichier(entrepriseId, d.fichierDao) ? d.fichierDao : null,
    daoNomOrigine: d.fichierDao && cheminFichier(entrepriseId, d.fichierDao) ? (d.nomFichierDao?.slice(0, 150) || 'DAO') : null,
    ...champsProjet(d),
    // Dossier · la mercuriale en vigueur à la création sert de guide à ce dossier
    mercurialeVersionId: await versionEnVigueur(d.epicentreExecution.trim().toUpperCase()),
    modeleLettre: typeof d.modeleLettre === 'string' && d.modeleLettre.trim() ? d.modeleLettre.slice(0, 20000) : null,
    delaiExecutionJours: Number.isInteger(d.delaiExecutionJours) && d.delaiExecutionJours! > 0 && d.delaiExecutionJours! <= 3650 ? d.delaiExecutionJours : null,
    materielExige: JSON.stringify(Array.isArray(d.materielExige)
      ? d.materielExige.map((e) => ({ designation: String(e?.designation ?? '').trim().slice(0, 255), quantite: Math.max(1, Math.round(Number(e?.quantite) || 1)) })).filter((e) => e.designation).slice(0, 50)
      : []),
  }).returning({ id: marches.id });
  // Historique des fichiers : le DAO analysé est rattaché au marché créé
  if (d.fichierDao && cheminFichier(entrepriseId, d.fichierDao)) await rattacherDao(entrepriseId, d.fichierDao, cree.id, d.numeroDao.trim());
  return (await getMarcheById(cree.id, entrepriseId))!.marche;
}

export async function getMarches(entrepriseId: number): Promise<MarcheVue[]> {
  const lignes = await db.select(colonnes).from(marches)
    .leftJoin(entreprises, eq(marches.entrepriseId, entreprises.id))
    .where(eq(marches.entrepriseId, entrepriseId))
    .orderBy(desc(marches.dateLimiteDepot));
  return lignes.map(versVue);
}

/** Marché + pièces SECOP de l'entreprise liée (statut au jour) + vérification à la date limite. */
export async function getMarcheById(id: number, entrepriseId: number): Promise<{ marche: MarcheVue; pieces: PieceSecopVue[]; verification: VerificationDossier | null } | null> {
  const [ligne] = await db.select(colonnes).from(marches)
    .leftJoin(entreprises, eq(marches.entrepriseId, entreprises.id))
    .where(and(eq(marches.id, id), eq(marches.entrepriseId, entrepriseId)));
  if (!ligne) return null;
  const marche = versVue(ligne);
  const pieces = marche.entrepriseId ? await listerPieces(marche.entrepriseId) : [];
  const verification = marche.entrepriseId ? verifierDossier(pieces, dateReference(marche.dateLimiteDepot)) : null;
  return { marche, pieces, verification };
}

/** Vérification du dossier à la date limite de dépôt du marché (pas à la date du jour). */
export async function verifierDossierMarche(id: number, entrepriseId: number): Promise<VerificationDossier | 'MARCHE_INTROUVABLE' | 'SANS_ENTREPRISE'> {
  const [m] = await db.select({ entrepriseId: marches.entrepriseId, dateLimiteDepot: marches.dateLimiteDepot })
    .from(marches).where(and(eq(marches.id, id), eq(marches.entrepriseId, entrepriseId)));
  if (!m) return 'MARCHE_INTROUVABLE';
  if (!m.entrepriseId) return 'SANS_ENTREPRISE';
  const pieces = await db.select({ typePiece: piecesSecop.typePiece, dateExpiration: piecesSecop.dateExpiration })
    .from(piecesSecop).where(eq(piecesSecop.entrepriseId, m.entrepriseId));
  return verifierDossier(pieces as { typePiece: TypePiece; dateExpiration: string }[], dateReference(m.dateLimiteDepot?.toISOString() ?? null));
}

/** Partie 6 · Contrôle des paramètres : coefficients entre 0,5 et 1,5, bas inférieur au haut, enveloppe positive. */
export function validerParametres(d: ParametresMarcheData): string[] {
  const p: string[] = [];
  if (d.utiliserMercuriale !== undefined && typeof d.utiliserMercuriale !== 'boolean') p.push('utiliserMercuriale doit être vrai ou faux');
  if (d.montantPrevisionnelHT != null && !(typeof d.montantPrevisionnelHT === 'number' && d.montantPrevisionnelHT > 0 && d.montantPrevisionnelHT < 1e13)) p.push('montant prévisionnel invalide');
  for (const k of ['coefOabBas', 'coefOabHaut'] as const) {
    const v = d[k];
    if (v !== undefined && !(typeof v === 'number' && v >= 0.5 && v <= 1.5)) p.push(`${k} doit être compris entre 0,5 et 1,5`);
  }
  p.push(...validerProjet(d));
  if (d.dateDemarrage != null && !/^\d{4}-\d{2}-\d{2}$/.test(String(d.dateDemarrage))) p.push('date de démarrage au format AAAA-MM-JJ');
  if (d.statutSoumission !== undefined && !(STATUTS_PROJET as readonly string[]).includes(d.statutSoumission)) p.push('statut du projet inconnu');
  if (d.dateLimiteDepot != null && Number.isNaN(new Date(String(d.dateLimiteDepot)).getTime())) p.push('date limite de dépôt invalide');
  if (d.delaiExecutionJours != null && !(Number.isInteger(d.delaiExecutionJours) && d.delaiExecutionJours > 0 && d.delaiExecutionJours <= 3650)) p.push('délai d’exécution entre 1 et 3650 jours');
  if (typeof d.coefOabBas === 'number' && typeof d.coefOabHaut === 'number' && d.coefOabBas >= d.coefOabHaut) p.push('le coefficient bas doit être inférieur au coefficient haut');
  return p;
}

/** Partie 6 · Mise à jour des paramètres de prix d'un marché de l'entreprise (null si introuvable). */
export async function majParametresMarche(id: number, entrepriseId: number, d: ParametresMarcheData): Promise<MarcheVue | null> {
  const maj: Partial<typeof marches.$inferInsert> = {};
  if (d.utiliserMercuriale !== undefined) maj.utiliserMercuriale = d.utiliserMercuriale;
  if (d.montantPrevisionnelHT !== undefined) maj.montantPrevisionnelHt = d.montantPrevisionnelHT === null ? null : String(d.montantPrevisionnelHT);
  if (d.coefOabBas !== undefined) maj.coefOabBas = String(d.coefOabBas);
  if (d.coefOabHaut !== undefined) maj.coefOabHaut = String(d.coefOabHaut);
  if (d.delaiExecutionJours !== undefined) maj.delaiExecutionJours = d.delaiExecutionJours;
  Object.assign(maj, champsProjet(d));
  if (d.statutSoumission !== undefined) maj.statutSoumission = d.statutSoumission;
  if (d.dateDemarrage !== undefined) maj.dateDemarrage = d.dateDemarrage || null;
  if (d.dateLimiteDepot !== undefined) maj.dateLimiteDepot = d.dateLimiteDepot ? new Date(d.dateLimiteDepot) : null;
  if (Object.keys(maj).length) {
    const r = await db.update(marches).set(maj).where(and(eq(marches.id, id), eq(marches.entrepriseId, entrepriseId))).returning({ id: marches.id });
    if (!r.length) return null;
  }
  return (await getMarcheById(id, entrepriseId))?.marche ?? null;
}

// ---------------------------------------------------------------------------------------------
// Projet · type de procédure et nature du marché (facultatifs)
// ---------------------------------------------------------------------------------------------
type ChampsProjet = { typeProcedure?: string | null; procedureAutre?: string | null; natureMarche?: string | null };

function validerProjet(d: ChampsProjet): string[] {
  const p: string[] = [];
  if (d.typeProcedure != null && d.typeProcedure !== '' && !(TYPES_PROCEDURE as readonly string[]).includes(d.typeProcedure)) p.push('type de procédure inconnu');
  if (d.natureMarche != null && d.natureMarche !== '' && !(NATURES_MARCHE as string[]).includes(d.natureMarche)) p.push('nature du marché inconnue');
  if (typeof d.procedureAutre === 'string' && d.procedureAutre.trim().length > 100) p.push('nom de la procédure trop long (100 caractères maximum)');
  return p;
}

/** Champs à enregistrer (seulement ceux fournis ; vide ou null efface). */
function champsProjet(d: ChampsProjet): Partial<typeof marches.$inferInsert> {
  const r: Partial<typeof marches.$inferInsert> = {};
  if (d.typeProcedure !== undefined) r.typeProcedure = d.typeProcedure || null;
  if (d.typeProcedure !== undefined || d.procedureAutre !== undefined) r.procedureAutre = d.typeProcedure === 'AUTRE' || (d.typeProcedure === undefined && d.procedureAutre) ? d.procedureAutre?.trim() || null : null;
  if (d.natureMarche !== undefined) r.natureMarche = d.natureMarche || null;
  return r;
}
