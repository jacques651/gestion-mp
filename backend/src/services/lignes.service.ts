// Partie 19.3 — Lignes de l'offre financière d'un marché, contrôlées par la mercuriale
import { conditionEnVigueur } from '@backend/services/mercuriale.service';
import { and, asc, count, desc, eq, ilike } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { lignesOffreFinanciere, marches, mercurialePrix, type MercurialePrix } from '@backend/db/schema';
import type { ArticleMercuriale, LigneOffreVue, NouvelleLigneData } from '@domain/entities';
import { verifierPrixMercuriale, type ResultatVerificationPrix } from '@domain/rules/mercuriale.rules';
import { appliquerRabais } from '@domain/rules/debourse.rules';

function versArticle(l: MercurialePrix): ArticleMercuriale {
  return {
    id: l.id, codeArticle: l.codeArticle, designation: l.designation, unite: l.unite, epicentre: l.epicentre,
    anneeVersion: l.anneeVersion, prixMinimum: Number(l.prixMinimum), prixMoyen: Number(l.prixMoyen), prixMaximum: Number(l.prixMaximum),
  };
}

/** Marché de l'entreprise (null si inexistant ou appartenant à une autre entreprise). */
export async function marcheDeLEntreprise(marcheId: number, entrepriseId: number) {
  const [m] = await db.select({ id: marches.id, epicentre: marches.epicentreExecution, utiliserMercuriale: marches.utiliserMercuriale }).from(marches)
    .where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  return m ?? null;
}

/** Condition SQL : articles de la version qui guide le dossier, sinon ceux en vigueur de l'épicentre. */
async function conditionMercuriale(epicentre: string, marcheId?: number) {
  if (marcheId) {
    const [m] = await db.select({ v: marches.mercurialeVersionId }).from(marches).where(eq(marches.id, marcheId));
    if (m?.v) return eq(mercurialePrix.versionId, m.v);
  }
  return conditionEnVigueur(epicentre);
}

/** Articles de la mercuriale d'un dossier (sa version guide) ou, sans dossier, celle EN VIGUEUR de l'épicentre. */
export async function listerArticles(epicentre: string, marcheId?: number): Promise<ArticleMercuriale[]> {
  return (await db.select().from(mercurialePrix).where(await conditionMercuriale(epicentre, marcheId)).orderBy(asc(mercurialePrix.codeArticle))).map(versArticle);
}

/**
 * Recherche de l'article : 1) identifiant choisi dans la liste, 2) code article, 3) désignation exacte
 * (insensible à la casse), toujours dans l'épicentre d'exécution du marché, version la plus récente.
 */
async function trouverArticle(d: Partial<NouvelleLigneData>, epicentre: string, marcheId?: number): Promise<ArticleMercuriale | undefined> {
  const base = () => db.select().from(mercurialePrix);
  // Dossier · la mercuriale qui guide ce dossier ; à défaut, celle en vigueur de l'épicentre
  const v = await conditionMercuriale(epicentre, marcheId);
  let ligne: MercurialePrix | undefined;
  if (d.mercurialeArticleId) {
    [ligne] = await base().where(and(eq(mercurialePrix.id, d.mercurialeArticleId), v));
  } else if (d.codeArticle?.trim()) {
    [ligne] = await base().where(and(eq(mercurialePrix.codeArticle, d.codeArticle.trim()), v)).limit(1);
  } else if (d.designation?.trim()) {
    [ligne] = await base().where(and(ilike(mercurialePrix.designation, d.designation.trim()), v)).limit(1);
  }
  return ligne ? versArticle(ligne) : undefined;
}

/** Vérification sans enregistrement (retour en temps réel pendant la saisie). */
export async function verifierLigne(
  d: Partial<NouvelleLigneData>, epicentre: string, marcheId?: number
): Promise<ResultatVerificationPrix & { article: ArticleMercuriale | null }> {
  const article = await trouverArticle(d, epicentre, marcheId);
  return { ...verifierPrixMercuriale(Number(d.prixUnitaireHT), article), article: article ?? null };
}

export async function listerLignes(marcheId: number): Promise<LigneOffreVue[]> {
  const lignes = await db.select({
    id: lignesOffreFinanciere.id, numItem: lignesOffreFinanciere.numItem, designation: lignesOffreFinanciere.designationDao,
    quantite: lignesOffreFinanciere.quantite, prix: lignesOffreFinanciere.prixUnitaireProposeHt,
    alerte: lignesOffreFinanciere.alerteMercuriale, codeArticle: mercurialePrix.codeArticle, unite: mercurialePrix.unite,
    uniteDao: lignesOffreFinanciere.uniteDao, chapitre: lignesOffreFinanciere.chapitre, sousChapitre: lignesOffreFinanciere.sousChapitre,
  }).from(lignesOffreFinanciere)
    .leftJoin(mercurialePrix, eq(lignesOffreFinanciere.mercurialeArticleId, mercurialePrix.id))
    .where(eq(lignesOffreFinanciere.marcheId, marcheId))
    .orderBy(asc(lignesOffreFinanciere.id));
  return lignes.map((l) => {
    const quantite = Number(l.quantite);
    const prixUnitaireHT = Number(l.prix);
    return {
      id: l.id, numItem: l.numItem, designation: l.designation, codeArticle: l.codeArticle, unite: l.unite ?? l.uniteDao,
      quantite, prixUnitaireHT, totalHT: Math.round(quantite * prixUnitaireHT * 100) / 100,
      alerteMercuriale: (l.alerte ?? 'CONFORME') as LigneOffreVue['alerteMercuriale'],
      chapitre: l.chapitre, sousChapitre: l.sousChapitre,
    };
  });
}

export function validerLigne(d: Partial<NouvelleLigneData>): string[] {
  const p: string[] = [];
  if (!d.mercurialeArticleId && !d.codeArticle?.trim() && !d.designation?.trim()) p.push('article obligatoire');
  if (typeof d.quantite !== 'number' || !(d.quantite > 0)) p.push('quantité positive obligatoire');
  // Import DAO · prix 0 accepté à la création : ligne « à chiffrer », signalée par la checklist
  if (typeof d.prixUnitaireHT !== 'number' || !Number.isFinite(d.prixUnitaireHT) || d.prixUnitaireHT < 0) p.push('prix unitaire positif ou nul obligatoire');
  return p;
}

/** Ajout d'une ligne : le statut mercuriale est calculé côté serveur et enregistré. */
// Partie 6 · utiliserMercuriale = false : prix libre, aucun rapprochement ni alerte (statut CONFORME)
export async function ajouterLigne(marcheId: number, epicentre: string, d: NouvelleLigneData, utiliserMercuriale = true): Promise<LigneOffreVue> {
  const article = utiliserMercuriale ? await trouverArticle(d, epicentre, marcheId) : undefined;
  // Prix encore non saisi (0) : aucun contrôle mercuriale tant que la ligne n'est pas chiffrée
  const statut = utiliserMercuriale && d.prixUnitaireHT > 0 ? verifierPrixMercuriale(d.prixUnitaireHT, article).statut : 'CONFORME';
  const [{ total }] = await db.select({ total: count() }).from(lignesOffreFinanciere).where(eq(lignesOffreFinanciere.marcheId, marcheId));
  const [cree] = await db.insert(lignesOffreFinanciere).values({
    marcheId,
    numItem: d.numItem?.trim().slice(0, 10) || String(total + 1),
    designationDao: article?.designation ?? d.designation?.trim() ?? d.codeArticle?.trim() ?? 'Article',
    quantite: String(d.quantite),
    uniteDao: d.unite?.trim().slice(0, 30) || null,
    // Étape 2 · Chapitre et sous-chapitre du DQE
    chapitre: d.chapitre?.trim().slice(0, 255) || null,
    sousChapitre: d.sousChapitre?.trim().slice(0, 255) || null,
    prixUnitaireProposeHt: String(d.prixUnitaireHT),
    mercurialeArticleId: article?.id ?? null,
    alerteMercuriale: statut,
  }).returning({ id: lignesOffreFinanciere.id });
  return (await listerLignes(marcheId)).find((l) => l.id === cree.id)!;
}

/**
 * Partie 7 · Modification d'une ligne du DQE (désignation, unité, quantité, prix, numéro) :
 * le statut mercuriale est recalculé, sauf en prix libres. Null si la ligne n'est pas dans ce marché.
 */
export async function modifierLigne(marcheId: number, ligneId: number, d: Partial<NouvelleLigneData>, utiliserMercuriale = true): Promise<LigneOffreVue | null> {
  const [l] = await db.select().from(lignesOffreFinanciere)
    .where(and(eq(lignesOffreFinanciere.id, ligneId), eq(lignesOffreFinanciere.marcheId, marcheId)));
  if (!l) return null;
  const prix = typeof d.prixUnitaireHT === 'number' ? d.prixUnitaireHT : Number(l.prixUnitaireProposeHt);
  let alerte = l.alerteMercuriale ?? 'CONFORME';
  if (!utiliserMercuriale) alerte = 'CONFORME';
  else if (l.mercurialeArticleId) {
    const [a] = await db.select().from(mercurialePrix).where(eq(mercurialePrix.id, l.mercurialeArticleId));
    alerte = verifierPrixMercuriale(prix, a ? versArticle(a) : undefined).statut;
  } else alerte = verifierPrixMercuriale(prix, undefined).statut;
  await db.update(lignesOffreFinanciere).set({
    ...(d.designation?.trim() ? { designationDao: d.designation.trim() } : {}),
    ...(d.numItem?.trim() ? { numItem: d.numItem.trim().slice(0, 10) } : {}),
    ...(d.unite !== undefined ? { uniteDao: d.unite.trim().slice(0, 30) || null } : {}),
    ...(d.chapitre !== undefined ? { chapitre: d.chapitre.trim().slice(0, 255) || null } : {}),
    ...(d.sousChapitre !== undefined ? { sousChapitre: d.sousChapitre.trim().slice(0, 255) || null } : {}),
    ...(typeof d.quantite === 'number' ? { quantite: String(d.quantite) } : {}),
    prixUnitaireProposeHt: String(prix),
    alerteMercuriale: alerte,
  }).where(eq(lignesOffreFinanciere.id, ligneId));
  return (await listerLignes(marcheId)).find((x) => x.id === ligneId) ?? null;
}

/** Partie 7 · Contrôle d'une modification partielle (seuls les champs fournis sont vérifiés). */
export function validerModificationLigne(d: Partial<NouvelleLigneData>): string[] {
  const p: string[] = [];
  if (d.quantite !== undefined && !(typeof d.quantite === 'number' && d.quantite > 0)) p.push('quantité positive');
  if (d.prixUnitaireHT !== undefined && !(typeof d.prixUnitaireHT === 'number' && d.prixUnitaireHT > 0)) p.push('prix unitaire positif');
  if (d.designation !== undefined && (typeof d.designation !== 'string' || !d.designation.trim())) p.push('désignation non vide');
  return p;
}

export async function supprimerLigne(marcheId: number, ligneId: number): Promise<boolean> {
  const r = await db.delete(lignesOffreFinanciere)
    .where(and(eq(lignesOffreFinanciere.id, ligneId), eq(lignesOffreFinanciere.marcheId, marcheId))).returning({ id: lignesOffreFinanciere.id });
  return r.length > 0;
}

/**
 * Partie 6.3 du manuel — Rabais appliqué de manière uniforme sur l'ensemble du DQE :
 * chaque prix unitaire est réduit du même pourcentage (arrondi au franc), puis recontrôlé par la mercuriale,
 * de sorte que le calcul ligne par ligne reste mathématiquement exact.
 */
export async function appliquerRabaisUniforme(marcheId: number, rabaisPct: number): Promise<LigneOffreVue[]> {
  const [{ libre }] = await db.select({ libre: marches.utiliserMercuriale }).from(marches).where(eq(marches.id, marcheId));
  await db.transaction(async (tx) => {
    const lignes = await tx.select().from(lignesOffreFinanciere).where(eq(lignesOffreFinanciere.marcheId, marcheId));
    for (const l of lignes) {
      const nouveauPrix = appliquerRabais(Number(l.prixUnitaireProposeHt), rabaisPct);
      let alerte = l.alerteMercuriale ?? 'CONFORME';
      if (libre === false) alerte = 'CONFORME';
      else if (l.mercurialeArticleId) {
        const [a] = await tx.select().from(mercurialePrix).where(eq(mercurialePrix.id, l.mercurialeArticleId));
        if (a) alerte = verifierPrixMercuriale(nouveauPrix, versArticle(a)).statut;
      } else {
        alerte = verifierPrixMercuriale(nouveauPrix, undefined).statut;
      }
      await tx.update(lignesOffreFinanciere).set({ prixUnitaireProposeHt: String(nouveauPrix), alerteMercuriale: alerte })
        .where(eq(lignesOffreFinanciere.id, l.id));
    }
  });
  return listerLignes(marcheId);
}
