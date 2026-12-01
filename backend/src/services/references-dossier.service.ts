// Dossier · documents de référence : le DAO du dossier (un par dossier, obligatoire) et la mercuriale qui a servi
// de guide aux prix (partagée entre dossiers, version figée à la création, que l'on peut faire évoluer).
import { and, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { lignesOffreFinanciere, marches, mercurialePrix, mercurialeVersions } from '@backend/db/schema';
import { verifierPrixMercuriale } from '@domain/rules/mercuriale.rules';
import { cheminFichier } from '@backend/services/fichiers.service';
import { versionEnVigueur } from '@backend/services/mercuriale.service';

export interface VersionResume { id: number; epicentre: string; annee: number; nomFichier: string; importeLe: string; nombreArticles: number; aUnFichier: boolean }
export interface ReferencesDossier {
  dao: { nom: string | null; present: boolean };
  /** Mercuriale qui guide ce dossier (null : aucune mercuriale pour l'épicentre) */
  mercuriale: VersionResume | null;
  /** Version plus récente disponible pour l'épicentre (null si le dossier utilise déjà la version en vigueur) */
  plusRecente: VersionResume | null;
  utiliserMercuriale: boolean;
}

async function resume(id: number | null): Promise<VersionResume | null> {
  if (!id) return null;
  const [v] = await db.select().from(mercurialeVersions).where(eq(mercurialeVersions.id, id));
  return v ? { id: v.id, epicentre: v.epicentre, annee: v.annee, nomFichier: v.nomFichier, importeLe: v.importeLe.toISOString(), nombreArticles: v.nombreArticles, aUnFichier: !!v.fichier } : null;
}

export async function referencesDossier(marcheId: number, entrepriseId: number): Promise<ReferencesDossier | null> {
  const [m] = await db.select({ f: marches.daoFichier, n: marches.daoNomOrigine, v: marches.mercurialeVersionId, ep: marches.epicentreExecution, u: marches.utiliserMercuriale })
    .from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  if (!m) return null;
  const enVigueur = await versionEnVigueur(m.ep);
  // Dossier créé avant cette évolution : la version en vigueur lui est rattachée
  const actuelle = m.v ?? enVigueur;
  if (!m.v && enVigueur) await db.update(marches).set({ mercurialeVersionId: enVigueur }).where(eq(marches.id, marcheId));
  return {
    dao: { nom: m.n, present: !!cheminFichier(entrepriseId, m.f) },
    mercuriale: await resume(actuelle),
    plusRecente: enVigueur && enVigueur !== actuelle ? await resume(enVigueur) : null,
    utiliserMercuriale: m.u !== false,
  };
}

/** Le dossier passe à une autre version (par défaut celle en vigueur) : chaque ligne est rapprochée par code et ses alertes recalculées. */
export async function changerMercuriale(marcheId: number, entrepriseId: number, versionId?: number): Promise<ReferencesDossier | null> {
  const [m] = await db.select({ ep: marches.epicentreExecution, u: marches.utiliserMercuriale }).from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  if (!m) return null;
  const cible = versionId ?? await versionEnVigueur(m.ep);
  if (!cible) return referencesDossier(marcheId, entrepriseId);
  const [v] = await db.select({ ep: mercurialeVersions.epicentre }).from(mercurialeVersions).where(eq(mercurialeVersions.id, cible));
  if (!v || v.ep !== m.ep.toUpperCase()) return null;
  await db.update(marches).set({ mercurialeVersionId: cible }).where(eq(marches.id, marcheId));
  const lignes = await db.select({ id: lignesOffreFinanciere.id, a: lignesOffreFinanciere.mercurialeArticleId, prix: lignesOffreFinanciere.prixUnitaireProposeHt, code: mercurialePrix.codeArticle })
    .from(lignesOffreFinanciere).leftJoin(mercurialePrix, eq(lignesOffreFinanciere.mercurialeArticleId, mercurialePrix.id)).where(eq(lignesOffreFinanciere.marcheId, marcheId));
  for (const l of lignes) {
    if (!l.code) continue;
    const [n] = await db.select().from(mercurialePrix).where(and(eq(mercurialePrix.versionId, cible), eq(mercurialePrix.codeArticle, l.code))).limit(1);
    const article = n ? { id: n.id, codeArticle: n.codeArticle, designation: n.designation, unite: n.unite, epicentre: n.epicentre, anneeVersion: n.anneeVersion,
      prixMinimum: Number(n.prixMinimum), prixMoyen: Number(n.prixMoyen), prixMaximum: Number(n.prixMaximum) } : undefined;
    const statut = m.u === false || !(Number(l.prix) > 0) ? 'CONFORME' : verifierPrixMercuriale(Number(l.prix), article).statut;
    await db.update(lignesOffreFinanciere).set({ mercurialeArticleId: n?.id ?? null, alerteMercuriale: statut }).where(eq(lignesOffreFinanciere.id, l.id));
  }
  return referencesDossier(marcheId, entrepriseId);
}
