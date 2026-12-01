// Partie 13.4 · Import de la mercuriale en base (insertion ou mise à jour)
import { and, asc, count, desc, eq, isNull, or, sql } from 'drizzle-orm';
import type { ArticleMercuriale } from '@domain/entities';
import { categorieArticle, verifierCorrespondanceMercuriale } from '@domain/rules/mercuriale-version.rules';
import { db } from '@backend/db/index';
import { mercurialePrix, mercurialeVersions } from '@backend/db/schema';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { analyserTableau, lireCsv, lireXlsx, type Correspondance, type LigneMercurialeImport } from '@backend/services/mercuriale-import.parser';
import { conserverFichierMercuriale } from '@backend/services/historique-fichiers.service';
import { ErreurDao, tableauxBrutsPdf } from '@backend/services/dao-import.service';

/** Partie 13.4 · Fichier refusé avant tout enregistrement (ne correspond pas à la mercuriale choisie). */
export class ErreurMercuriale extends Error {}

/** Partie 13.4 · Lignes brutes d'un fichier de mercuriale : tableur, CSV, ou PDF (tableaux OpenDataLoader, OCR si scan). */
export async function lireFichierMercuriale(tampon: Buffer, nomFichier: string): Promise<unknown[][]> {
  const extension = nomFichier.toLowerCase().split('.').pop();
  if (extension === 'csv') return lireCsv(tampon.toString('utf8'));
  if (extension === 'pdf' || tampon.subarray(0, 5).toString() === '%PDF-') return lirePdfMercuriale(tampon);
  return lireXlsx(tampon);
}

/** PDF : toutes les lignes de tous les tableaux, dans l'ordre (l'en-tête répété sur chaque page est ignoré à l'analyse). */
async function lirePdfMercuriale(tampon: Buffer): Promise<unknown[][]> {
  const fichier = path.join(os.tmpdir(), `gmp-merc-${crypto.randomUUID()}.pdf`);
  fs.writeFileSync(fichier, tampon, { mode: 0o600 });
  try {
    try { return await tableauxBrutsPdf(fichier); } catch (e) {
      if (e instanceof ErreurDao) throw new ErreurMercuriale(e.message.replace('Ce DAO', 'Cette mercuriale'));
      throw e;
    }
  } finally {
    fs.rmSync(fichier, { force: true });
  }
}

export interface ApercuMercuriale {
  correspondance: Correspondance;
  titre: string;
  total: number;
  valides: number;
  apercu: LigneMercurialeImport[];
  erreurs: string[];
}

/** Partie 13.4 · Aperçu avant import : colonnes reconnues (intitulés d'origine) et premières lignes, rien n'est enregistré. */
export async function apercuMercuriale(tampon: Buffer, nomFichier: string): Promise<ApercuMercuriale> {
  const brut = await lireFichierMercuriale(tampon, nomFichier);
  const r = analyserTableau(brut);
  return { correspondance: r.correspondance ?? {}, titre: r.titre ?? '', total: r.total, valides: r.lignes.length, apercu: r.lignes.slice(0, 50), erreurs: r.erreurs.slice(0, 20) };
}

export interface ResumeImport {
  total: number;
  inseres: number;
  misAJour: number;
  erreurs: string[];
  /** Historique · version créée par cet import */
  versionId?: number;
}

export async function importerMercuriale(
  tampon: Buffer,
  nomFichier: string,
  epicentre: string,
  anneeVersion: number
): Promise<ResumeImport> {
  // 1. Lecture du fichier selon son extension (.xlsx, .csv ou .pdf)
  let brut: unknown[][];
  try {
    brut = await lireFichierMercuriale(tampon, nomFichier);
  } catch (e) {
    if (e instanceof ErreurMercuriale) throw e;
    return { total: 0, inseres: 0, misAJour: 0, erreurs: ['Fichier illisible : vérifiez qu\'il s\'agit bien d\'un .xlsx, .csv ou .pdf valide.'] };
  }

  // 2. Validation ligne par ligne
  const { lignes, erreurs, total, titre } = analyserTableau(brut);

  // Partie 13.4 · Filtrage strict : un fichier d'une autre année ou d'un autre épicentre est refusé
  const refus = verifierCorrespondanceMercuriale({ nomFichier, titre: titre ?? '' }, epicentre, anneeVersion);
  if (refus) throw new ErreurMercuriale(refus);
  let inseres = 0;
  let misAJour = 0;

  // Historique · chaque import crée une nouvelle version : les mercuriales précédentes sont conservées
  const [version] = await db.insert(mercurialeVersions).values({ epicentre, annee: anneeVersion, nomFichier: nomFichier.slice(0, 255) }).returning({ id: mercurialeVersions.id });

  // 3. Enregistrement dans une transaction (tout ou rien en cas d'erreur base)
  await db.transaction(async (tx) => {
    for (const l of lignes) {
      try {
        const [res] = await tx
          .insert(mercurialePrix)
          .values({
            codeArticle: l.codeArticle,
            designation: l.designation,
            unite: l.unite,
            epicentre,
            anneeVersion,
            prixMinimum: String(l.prixMinimum),
            prixMoyen: String(l.prixMoyen),
            prixMaximum: String(l.prixMaximum),
            versionId: version.id,
          })
          // Même code répété dans le fichier : la dernière ligne l'emporte
          .onConflictDoUpdate({
            target: [mercurialePrix.codeArticle, mercurialePrix.versionId],
            set: {
              designation: sql`excluded.designation`,
              unite: sql`excluded.unite`,
              prixMinimum: sql`excluded.prix_minimum`,
              prixMoyen: sql`excluded.prix_moyen`,
              prixMaximum: sql`excluded.prix_maximum`,
            },
          })
          // xmax = 0 : ligne nouvellement insérée ; sinon, ligne existante mise à jour
          .returning({ insere: sql<boolean>`(xmax = 0)` });
        if (res?.insere) inseres++;
        else misAJour++;
      } catch (e) {
        erreurs.push(`Article ${l.codeArticle} : échec d'enregistrement (${(e as Error).message}).`);
        throw e; // annule la transaction : pas d'import partiel incohérent
      }
    }
  }).catch(() => {
    inseres = 0;
    misAJour = 0;
  });
  // Version vide (échec) supprimée ; sinon son nombre d'articles est enregistré
  if (inseres + misAJour === 0) await db.delete(mercurialeVersions).where(eq(mercurialeVersions.id, version.id));
  // Historique des fichiers : le fichier d'origine de la version est conservé (téléchargeable)
  else await db.update(mercurialeVersions).set({ nombreArticles: inseres, fichier: conserverFichierMercuriale(version.id, nomFichier, tampon) }).where(eq(mercurialeVersions.id, version.id));

  return { total, inseres, misAJour, erreurs, versionId: inseres + misAJour ? version.id : undefined };
}

// ---------------------------------------------------------------------------------------------
// Partie 13.4 · Consultation : une seule mercuriale à la fois (épicentre + année), recherche et catégorie
// ---------------------------------------------------------------------------------------------

/** Historique · une version par import ; enVigueur : la plus récente de l'épicentre (année, puis date d'import). */
export interface VersionMercuriale {
  id: number; epicentre: string; anneeVersion: number; nombreArticles: number; nomFichier: string; importeLe: string; enVigueur: boolean;
  /** Fichier d'origine conservé (téléchargeable) */
  aUnFichier?: boolean;
}

/** Toutes les versions, de la plus récente à la plus ancienne pour chaque épicentre. */
export async function listerVersions(): Promise<VersionMercuriale[]> {
  const r = await db.select().from(mercurialeVersions)
    .orderBy(asc(mercurialeVersions.epicentre), desc(mercurialeVersions.annee), desc(mercurialeVersions.importeLe), desc(mercurialeVersions.id));
  // Articles saisis hors import (sans version) : présentés comme une version par épicentre et année
  const libres = await db.select({ epicentre: mercurialePrix.epicentre, annee: mercurialePrix.anneeVersion, n: count() }).from(mercurialePrix)
    .where(isNull(mercurialePrix.versionId)).groupBy(mercurialePrix.epicentre, mercurialePrix.anneeVersion);
  const toutes = [
    ...r.map((v) => ({ id: v.id, epicentre: v.epicentre, anneeVersion: v.annee, nombreArticles: v.nombreArticles, nomFichier: v.nomFichier, importeLe: v.importeLe.toISOString(), aUnFichier: !!v.fichier })),
    ...libres.map((l) => ({ id: 0, epicentre: l.epicentre, anneeVersion: l.annee, nombreArticles: Number(l.n), nomFichier: 'Saisie directe', importeLe: '' })),
  ].sort((x, y) => x.epicentre.localeCompare(y.epicentre) || y.anneeVersion - x.anneeVersion || y.importeLe.localeCompare(x.importeLe) || y.id - x.id);
  const vues = new Set<string>();
  return toutes.map((v) => {
    const enVigueur = !vues.has(v.epicentre);
    vues.add(v.epicentre);
    return { ...v, enVigueur };
  });
}

/**
 * Articles en vigueur d'un épicentre : ceux de sa version la plus récente, plus les articles saisis hors import
 * (sans version, par exemple l'article d'exemple ou une saisie directe).
 */
export async function conditionEnVigueur(epicentre: string) {
  const v = await versionEnVigueur(epicentre);
  const libres = and(isNull(mercurialePrix.versionId), eq(mercurialePrix.epicentre, epicentre.toUpperCase()));
  return v === null ? libres : or(eq(mercurialePrix.versionId, v), libres);
}

/** Version en vigueur d'un épicentre (null si aucune mercuriale). */
export async function versionEnVigueur(epicentre: string): Promise<number | null> {
  const [v] = await db.select({ id: mercurialeVersions.id }).from(mercurialeVersions).where(eq(mercurialeVersions.epicentre, epicentre.toUpperCase()))
    .orderBy(desc(mercurialeVersions.annee), desc(mercurialeVersions.importeLe), desc(mercurialeVersions.id)).limit(1);
  return v?.id ?? null;
}

export interface ConsultationMercuriale {
  articles: (ArticleMercuriale & { categorie: string })[];
  categories: string[];
  total: number;
}

/** Articles de LA mercuriale choisie uniquement, filtrés par texte (code ou désignation) et catégorie. */
export async function consulterMercuriale(epicentre: string, anneeVersion: number, recherche = '', categorie = '', versionId?: number): Promise<ConsultationMercuriale> {
  // Historique · version demandée, sinon la plus récente de cet épicentre et de cette année
  const [v] = versionId ? [{ id: versionId }] : await db.select({ id: mercurialeVersions.id }).from(mercurialeVersions)
    .where(and(eq(mercurialeVersions.epicentre, epicentre.toUpperCase()), eq(mercurialeVersions.annee, anneeVersion)))
    .orderBy(desc(mercurialeVersions.importeLe), desc(mercurialeVersions.id)).limit(1);
  const lignes = v ? await db.select().from(mercurialePrix)
    .where(and(eq(mercurialePrix.epicentre, epicentre.toUpperCase()), eq(mercurialePrix.versionId, v.id)))
    .orderBy(asc(mercurialePrix.codeArticle)) : [];
  const tous = lignes.map((l) => ({
    id: l.id, codeArticle: l.codeArticle, designation: l.designation, unite: l.unite, epicentre: l.epicentre,
    anneeVersion: l.anneeVersion, prixMinimum: Number(l.prixMinimum), prixMoyen: Number(l.prixMoyen), prixMaximum: Number(l.prixMaximum),
    categorie: categorieArticle(l.codeArticle),
  }));
  const sansAccents = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const mots = sansAccents(recherche).split(/\s+/).filter(Boolean);
  const articles = tous.filter((a) => (!categorie || a.categorie === categorie.toUpperCase())
    && mots.every((m) => sansAccents(`${a.codeArticle} ${a.designation}`).includes(m)));
  const categories = [...new Set(tous.map((a) => a.categorie))].sort((x, y) => x.localeCompare(y, 'fr', { numeric: true }));
  return { articles, categories, total: tous.length };
}
