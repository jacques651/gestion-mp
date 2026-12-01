// Partie 13.3 — Données d'exemple de mercuriale (à remplacer par l'import officiel)
import { sql } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { mercurialePrix, mercurialeVersions } from '@backend/db/schema';

/** Insère l'article d'exemple uniquement si la mercuriale est vide. */
export async function insererExempleSiVide(): Promise<boolean> {
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(mercurialePrix);
  if (total > 0) return false;
  // Historique · l'exemple forme sa propre version
  const [v] = await db.insert(mercurialeVersions).values({ epicentre: 'OUAGADOUGOU', annee: 2026, nomFichier: 'Exemple', nombreArticles: 1 }).returning({ id: mercurialeVersions.id });
  await db
    .insert(mercurialePrix)
    .values([
      { codeArticle: '12.04', designation: 'Article exemple', unite: 'Unité', epicentre: 'OUAGADOUGOU',
        anneeVersion: 2026, prixMinimum: '550000', prixMoyen: '625000', prixMaximum: '700000', versionId: v.id },
    ])
    .onConflictDoNothing();
  return true;
}

// Exécution directe : `npm run seed:backend`
if (process.argv[1]?.replace(/\\/g, '/').endsWith('src/db/seed.ts')) {
  const { initDB, client } = await import('@backend/db/index');
  await initDB();
  console.log((await insererExempleSiVide()) ? "Mercuriale d'exemple insérée." : 'Mercuriale déjà remplie, rien à faire.');
  await client.close();
}
