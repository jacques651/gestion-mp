// Historique des fichiers importés : DAO (par entreprise) et mercuriales (référentiel commun).
// Chaque fichier reste téléchargeable ; un DAO peut être supprimé de l'historique s'il ne sert à aucun dossier.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db, dossierData } from '@backend/db/index';
import { daosImportes, marches, mercurialeVersions } from '@backend/db/schema';
import { cheminFichier, dossierEntreprise } from '@backend/services/fichiers.service';

// --- DAO ---

export interface DaoImporte { id: number; nomOrigine: string; importeLe: string; numeroDao: string | null; marcheId: number | null; marcheNumero: string | null; marcheObjet: string | null }

/** Enregistre un DAO importé (sans échec bloquant : l'analyse ne doit jamais échouer à cause de l'historique). */
export async function enregistrerDaoImporte(entrepriseId: number, fichier: string, nomOrigine: string, numeroDao?: string | null, marcheId?: number | null): Promise<void> {
  try {
    await db.insert(daosImportes).values({ entrepriseId, fichier, nomOrigine: nomOrigine.slice(0, 150) || 'DAO', numeroDao: numeroDao?.slice(0, 100) || null, marcheId: marcheId ?? null })
      .onConflictDoNothing();
  } catch { /* historique indisponible : sans conséquence sur l'import */ }
}

/** Rattache le DAO analysé au marché créé ensuite. */
export async function rattacherDao(entrepriseId: number, fichier: string, marcheId: number, numeroDao?: string): Promise<void> {
  await db.update(daosImportes).set({ marcheId, ...(numeroDao ? { numeroDao: numeroDao.slice(0, 100) } : {}) })
    .where(and(eq(daosImportes.entrepriseId, entrepriseId), eq(daosImportes.fichier, fichier)));
}

/** Reprise des DAO conservés avant l'historique (fichiers « dao-… » du dossier de l'entreprise). */
async function reprendreAnciens(entrepriseId: number): Promise<void> {
  const dossier = dossierEntreprise(entrepriseId);
  if (!fs.existsSync(dossier)) return;
  const connus = new Set((await db.select({ f: daosImportes.fichier }).from(daosImportes).where(eq(daosImportes.entrepriseId, entrepriseId))).map((x) => x.f));
  const lies = await db.select({ id: marches.id, f: marches.daoFichier, n: marches.daoNomOrigine, num: marches.numeroDao }).from(marches).where(eq(marches.entrepriseId, entrepriseId));
  for (const nom of fs.readdirSync(dossier).filter((n) => /^dao-/.test(n) && !connus.has(n))) {
    const m = lies.find((x) => x.f === nom);
    await db.insert(daosImportes).values({ entrepriseId, fichier: nom, nomOrigine: m?.n || 'DAO importé avant l’historique', numeroDao: m?.num ?? null, marcheId: m?.id ?? null,
      importeLe: fs.statSync(path.join(dossier, nom)).mtime }).onConflictDoNothing();
  }
}

export async function listerDaos(entrepriseId: number): Promise<DaoImporte[]> {
  await reprendreAnciens(entrepriseId);
  const r = await db.select({ d: daosImportes, num: marches.numeroDao, obj: marches.objetMarche }).from(daosImportes)
    .leftJoin(marches, and(eq(daosImportes.marcheId, marches.id), eq(marches.entrepriseId, entrepriseId)))
    .where(eq(daosImportes.entrepriseId, entrepriseId)).orderBy(desc(daosImportes.importeLe), desc(daosImportes.id));
  return r.map(({ d, num, obj }) => ({ id: d.id, nomOrigine: d.nomOrigine, importeLe: d.importeLe.toISOString(), numeroDao: d.numeroDao, marcheId: num ? d.marcheId : null, marcheNumero: num, marcheObjet: obj }));
}

export async function fichierDao(entrepriseId: number, id: number): Promise<{ chemin: string; nom: string } | null> {
  const [d] = await db.select().from(daosImportes).where(and(eq(daosImportes.id, id), eq(daosImportes.entrepriseId, entrepriseId)));
  const c = cheminFichier(entrepriseId, d?.fichier);
  return c ? { chemin: c, nom: d!.nomOrigine } : null;
}

/**
 * Supprime un DAO de l'historique (ligne et fichier). Refusé si c'est le DAO d'un dossier :
 * chaque dossier doit garder le DAO qui a servi à le monter.
 */
export async function supprimerDao(entrepriseId: number, id: number): Promise<'OK' | 'INTROUVABLE' | { utilisePar: string }> {
  const [d] = await db.select().from(daosImportes).where(and(eq(daosImportes.id, id), eq(daosImportes.entrepriseId, entrepriseId)));
  if (!d) return 'INTROUVABLE';
  const [m] = await db.select({ num: marches.numeroDao }).from(marches).where(and(eq(marches.entrepriseId, entrepriseId), eq(marches.daoFichier, d.fichier))).limit(1);
  if (m) return { utilisePar: m.num };
  await db.delete(daosImportes).where(and(eq(daosImportes.id, id), eq(daosImportes.entrepriseId, entrepriseId)));
  // Fichier effacé aussi : sinon la reprise des anciens DAO le remettrait dans l'historique
  const c = cheminFichier(entrepriseId, d.fichier);
  if (c) fs.rmSync(c, { force: true });
  return 'OK';
}

// --- Mercuriales ---

const dossierMercuriales = () => path.resolve(dossierData, 'mercuriales');

/** Conserve le fichier d'origine d'une version de mercuriale. */
export function conserverFichierMercuriale(versionId: number, nomFichier: string, tampon: Buffer): string | null {
  try {
    const ext = (nomFichier.match(/\.(xlsx|csv|pdf)$/i)?.[1] ?? 'bin').toLowerCase();
    fs.mkdirSync(dossierMercuriales(), { recursive: true });
    const nom = `mercuriale-${versionId}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    fs.writeFileSync(path.join(dossierMercuriales(), nom), tampon, { mode: 0o600 });
    return nom;
  } catch { return null; }
}

export async function fichierMercuriale(versionId: number): Promise<{ chemin: string; nom: string } | null> {
  const [v] = await db.select().from(mercurialeVersions).where(eq(mercurialeVersions.id, versionId));
  if (!v?.fichier || !/^mercuriale-[\w-]+\.(xlsx|csv|pdf|bin)$/.test(v.fichier)) return null;
  const c = path.join(dossierMercuriales(), v.fichier);
  return fs.existsSync(c) ? { chemin: c, nom: v.nomFichier } : null;
}
