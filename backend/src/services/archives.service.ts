// Archives · Enregistrement de chaque dossier monté avec tous ses éléments, en versions figées :
// DAO d'origine, dossier final (offres technique et financière, ORIGINAL et COPIE), dossier complet (ZIP des enveloppes),
// mercuriale utilisée, données du marché (JSON) et pièces jointes. Un ZIP par version, dans data/archives/entreprise-<id>/.
import { fichierMercuriale } from '@backend/services/historique-fichiers.service';
import fs from 'node:fs';
import path from 'node:path';
import { ZipArchive } from '@archiver/archiver';
import { and, desc, eq, max } from 'drizzle-orm';
import { db, dossierData } from '@backend/db/index';
import { archivesDossiers, marches } from '@backend/db/schema';
import type { ArchiveDossier } from '@domain/entities';
import { versCsv, nettoyerNomFichier } from '@domain/utils/dossier';
import { getMarcheById } from '@backend/services/marche.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { listerArticles, listerLignes } from '@backend/services/lignes.service';
import { checklistMarche, piecesJointesMarche } from '@backend/services/checklist.service';
import { listerExperts } from '@backend/services/experts.service';
import { listerSimilaires, tableauMaterielMarche } from '@backend/services/references.service';
import { assemblerDossier } from '@backend/services/assemblage.service';
import { genererDossierComplet } from '@backend/services/dossier.service';
import { cheminFichier } from '@backend/services/fichiers.service';
import type { OptionsLettre } from '@backend/services/pdf.service';
import { montantsLettre } from '@domain/utils/lettrePartie5';

const dossierArchives = (entrepriseId: number) => path.resolve(dossierData, 'archives', `entreprise-${entrepriseId}`);

function zipEnMemoire(fichiers: { chemin: string; contenu: Buffer | string }[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 9 } });
    const m: Buffer[] = [];
    archive.on('data', (c: Buffer) => m.push(c));
    archive.on('end', () => resolve(Buffer.concat(m)));
    archive.on('warning', reject);
    archive.on('error', reject);
    for (const f of fichiers) archive.append(f.contenu, { name: f.chemin, date: new Date() });
    void archive.finalize();
  });
}

const versVue = (a: typeof archivesDossiers.$inferSelect, m: { numeroDao: string; objetMarche: string }): ArchiveDossier => ({
  id: a.id, marcheId: a.marcheId, numeroDao: m.numeroDao, objetMarche: m.objetMarche, version: a.version, libelle: a.libelle,
  taille: a.taille, completude: a.completude, totalTTC: a.totalTtc == null ? null : Number(a.totalTtc), creeLe: a.creeLe.toISOString(),
});

/** Archives de l'entreprise (toutes, ou celles d'un marché), les plus récentes d'abord. */
export async function listerArchives(entrepriseId: number, marcheId?: number): Promise<ArchiveDossier[]> {
  const lignes = await db.select({ a: archivesDossiers, numeroDao: marches.numeroDao, objetMarche: marches.objetMarche }).from(archivesDossiers)
    .innerJoin(marches, eq(archivesDossiers.marcheId, marches.id))
    .where(marcheId ? and(eq(archivesDossiers.entrepriseId, entrepriseId), eq(archivesDossiers.marcheId, marcheId)) : eq(archivesDossiers.entrepriseId, entrepriseId))
    .orderBy(desc(archivesDossiers.creeLe), desc(archivesDossiers.version));
  return lignes.map((l) => versVue(l.a, l));
}

/** Enregistre une nouvelle version du dossier monté ; null si le marché n'existe pas pour l'entreprise. */
export async function archiverDossier(marcheId: number, entrepriseId: number, libelle: string, o: OptionsLettre): Promise<ArchiveDossier | { erreur: string } | null> {
  const detail = await getMarcheById(marcheId, entrepriseId);
  const entreprise = await getEntreprise(entrepriseId);
  if (!detail || !entreprise) return null;
  const m = detail.marche;
  const fichiers: { chemin: string; contenu: Buffer | string }[] = [];
  const avertissements: string[] = [];

  // 1. DAO d'origine
  const [mm] = await db.select({ f: marches.daoFichier, n: marches.daoNomOrigine }).from(marches).where(eq(marches.id, marcheId));
  const dao = cheminFichier(entrepriseId, mm?.f);
  if (dao) fichiers.push({ chemin: `01_DAO/${nettoyerNomFichier(path.basename(mm!.n ?? 'DAO', path.extname(mm!.n ?? ''))) || 'DAO'}${path.extname(dao)}`, contenu: fs.readFileSync(dao) });
  else avertissements.push('DAO d’origine non conservé (marché créé sans import, ou avant cette version) : joignez-le sur le Détail marché.');

  // 2. Dossier final : deux offres, ORIGINAL et COPIE
  for (const offre of ['TECHNIQUE', 'FINANCIERE'] as const) {
    for (const ex of ['ORIGINAL', 'COPIE'] as const) {
      const r = await assemblerDossier(marcheId, entrepriseId, offre, ex, o);
      if (r.ok) fichiers.push({ chemin: `02_Dossier_final/${r.nomFichier}`, contenu: r.pdf });
      else if (ex === 'ORIGINAL') avertissements.push(`Offre ${offre === 'TECHNIQUE' ? 'technique' : 'financière'} non générée : ${r.erreur}`);
    }
  }

  // 3. Dossier complet par enveloppes (ZIP actuel)
  const complet = await genererDossierComplet(marcheId, entrepriseId, o);
  if (complet.ok) fichiers.push({ chemin: `03_Dossier_complet/${complet.nomFichier}`, contenu: complet.zip });

  // 4. Mercuriale : la version qui a guidé ce dossier (fichier d'origine si conservé, et ses articles), contrôle des lignes
  const lignes = await listerLignes(marcheId);
  const articles = await listerArticles(m.epicentreExecution, marcheId);
  if (m.mercurialeVersionId) {
    const f = await fichierMercuriale(m.mercurialeVersionId);
    if (f) fichiers.push({ chemin: `04_Mercuriale/${nettoyerNomFichier(path.basename(f.nom, path.extname(f.nom))) || 'mercuriale'}${path.extname(f.chemin)}`, contenu: fs.readFileSync(f.chemin) });
  }
  if (articles.length) {
    fichiers.push({ chemin: `04_Mercuriale/mercuriale_${nettoyerNomFichier(m.epicentreExecution)}_${articles[0].anneeVersion}.csv`,
      contenu: versCsv(['Code article', 'Désignation', 'Unité', 'Prix minimum', 'Prix moyen', 'Prix maximum', 'Année'], articles.map((a) => [a.codeArticle, a.designation, a.unite, a.prixMinimum, a.prixMoyen, a.prixMaximum, a.anneeVersion])) });
  }
  fichiers.push({ chemin: '04_Mercuriale/lignes_et_controle_mercuriale.csv', contenu: versCsv(['N°', 'Désignation', 'Code article', 'Unité', 'Quantité', 'Prix unitaire HT', 'Total HT', 'Contrôle'],
    lignes.map((l) => [l.numItem, l.designation, l.codeArticle ?? '', l.unite ?? '', l.quantite, l.prixUnitaireHT, l.totalHT, m.utiliserMercuriale ? l.alerteMercuriale : 'PRIX LIBRE'])) });

  // 5. Pièces jointes (checklist), dans leur format d'origine
  for (const p of await piecesJointesMarche(marcheId, entrepriseId)) fichiers.push({ chemin: `05_Pieces_jointes/${p.code.toLowerCase()}${path.extname(p.chemin)}`, contenu: fs.readFileSync(p.chemin) });

  // 6. Données du marché au moment de l'enregistrement (relecture, reprise, audit)
  const checklist = await checklistMarche(marcheId, entrepriseId);
  const donnees = {
    enregistreLe: new Date().toISOString(), libelle, marche: m, entreprise, lignes, checklist,
    experts: await listerExperts(entrepriseId), materiel: await tableauMaterielMarche(marcheId, entrepriseId), marchesSimilaires: await listerSimilaires(entrepriseId),
  };
  fichiers.push({ chemin: '06_Donnees/marche.json', contenu: JSON.stringify(donnees, null, 2) });
  fichiers.push({ chemin: 'LISEZ_MOI.txt', contenu: [
    `DOSSIER MONTÉ · ${m.numeroDao} · ${m.objetMarche}`, `Enregistré le ${new Date().toISOString().slice(0, 10)}${libelle ? ` · ${libelle}` : ''}`,
    `Complétude du dossier : ${checklist?.pourcentage ?? 0} %${checklist && !checklist.complet ? ` (${checklist.aCompleter} pièce(s) à compléter)` : ''}`, '',
    '01_DAO              DAO d’origine importé', '02_Dossier_final     Offres technique et financière, ORIGINAL et COPIE (PDF à imprimer)',
    '03_Dossier_complet   Dossier par enveloppes A, B, C (ZIP)', '04_Mercuriale        Mercuriale de l’épicentre et contrôle des prix des lignes',
    '05_Pieces_jointes    Pièces jointes dans leur format d’origine', '06_Donnees          Données du marché (JSON)',
    ...(avertissements.length ? ['', 'AVERTISSEMENTS', ...avertissements.map((a) => `· ${a}`)] : []),
  ].join('\r\n') });

  const zip = await zipEnMemoire(fichiers);
  const [{ derniere }] = await db.select({ derniere: max(archivesDossiers.version) }).from(archivesDossiers).where(eq(archivesDossiers.marcheId, marcheId));
  const version = (derniere ?? 0) + 1;
  const nom = `${nettoyerNomFichier(m.numeroDao)}_v${version}.zip`.replace(/[^A-Za-z0-9_.-]/g, '_');
  fs.mkdirSync(dossierArchives(entrepriseId), { recursive: true });
  fs.writeFileSync(path.join(dossierArchives(entrepriseId), nom), zip, { mode: 0o600 });
  const ttc = lignes.length ? montantsLettre(lignes.map((l) => l.totalHT), entreprise.regimeImposition, !!o.estFinancementExterieur).totalTTC : null;
  const [a] = await db.insert(archivesDossiers).values({ marcheId, entrepriseId, version, libelle: libelle.trim().slice(0, 200), fichier: nom, taille: zip.length,
    completude: checklist?.pourcentage ?? 0, totalTtc: ttc === null ? null : String(ttc) }).returning();
  return versVue(a, m);
}

/** Contenu d'une archive de l'entreprise, ou null. */
export async function fichierArchive(id: number, entrepriseId: number): Promise<{ contenu: Buffer; nom: string } | null> {
  const [a] = await db.select().from(archivesDossiers).where(and(eq(archivesDossiers.id, id), eq(archivesDossiers.entrepriseId, entrepriseId)));
  if (!a || !/^[A-Za-z0-9_.-]+\.zip$/.test(a.fichier)) return null;
  const f = path.join(dossierArchives(entrepriseId), a.fichier);
  return fs.existsSync(f) ? { contenu: fs.readFileSync(f), nom: a.fichier } : null;
}

/** Supprime une version (fichier et ligne). */
export async function supprimerArchive(id: number, entrepriseId: number): Promise<boolean> {
  const [a] = await db.delete(archivesDossiers).where(and(eq(archivesDossiers.id, id), eq(archivesDossiers.entrepriseId, entrepriseId))).returning();
  if (!a) return false;
  if (/^[A-Za-z0-9_.-]+\.zip$/.test(a.fichier)) fs.rmSync(path.join(dossierArchives(entrepriseId), a.fichier), { force: true });
  return true;
}
