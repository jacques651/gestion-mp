// Tests · donne aux marchés de la base de test le modèle de lettre d'un DAO réel (la lettre n'existe qu'au modèle du DAO)
import fs from 'node:fs';

export async function doterLettreDao(): Promise<void> {
  const { db } = await import('@backend/db/index');
  const { marches } = await import('@backend/db/schema');
  const modele = fs.readFileSync(new URL('../../../../shared/domain/utils/__tests__/modele-lettre-dpx.txt', import.meta.url), 'utf8');
  await db.update(marches).set({ modeleLettre: modele });
}
