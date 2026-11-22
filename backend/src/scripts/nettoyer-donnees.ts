// Partie 3.1 du manuel (conformité) · Migration : nettoyage des marchés importés avant la correction du parseur
// (balises <br>, entités &amp;, espaces multiples). Les champs sur une ligne ne gardent aucun retour à la ligne.
// Usage : arrêtez le logiciel (GESTION_MP.bat, choix 4), puis : npm run nettoyer:donnees -w backend
//         Dans le conteneur : node backend/dist/scripts/nettoyer-donnees.js (serveur arrêté)
import { eq } from 'drizzle-orm';
import { client, db, initDB } from '@backend/db/index';
import { exigerBaseLibre } from '@backend/db/verrou';
import { marches } from '@backend/db/schema';
import { nettoyerTexte } from '@domain/utils/texte';

// Champs texte du marché et longueur maximale de la colonne (null : texte libre)
const CHAMPS = { numeroDao: 100, autoriteContractante: 255, objetMarche: null, nomPrm: 255 } as const;
type Champ = keyof typeof CHAMPS;

/** Texte nettoyé sur une seule ligne, coupé sur une fin de mot si la colonne l'exige. */
function propre(v: string, max: number | null): string {
  const t = nettoyerTexte(v).replace(/\s*\n\s*/g, ' ').trim();
  if (max === null || t.length <= max) return t;
  const c = t.slice(0, max);
  const i = c.lastIndexOf(' ');
  return (i > max * 0.6 ? c.slice(0, i) : c).trim();
}

async function principal(): Promise<void> {
  exigerBaseLibre(process.argv.includes('--force'));
  await initDB();
  const tous = await db.select().from(marches);
  let nettoyes = 0;
  for (const m of tous) {
    const maj: Partial<typeof marches.$inferInsert> = {};
    for (const [champ, max] of Object.entries(CHAMPS) as [Champ, number | null][]) {
      const v = m[champ];
      if (typeof v !== 'string') continue;
      const p = propre(v, max);
      // Un champ facultatif vide devient NULL ; un champ obligatoire vidé par le nettoyage est laissé tel quel
      if (p !== v) {
        if (p) maj[champ] = p;
        else if (champ === 'nomPrm') maj.nomPrm = null;
      }
    }
    if (Object.keys(maj).length) {
      await db.update(marches).set(maj).where(eq(marches.id, m.id));
      nettoyes++;
      console.log(`  Marché ${m.id} : ${Object.keys(maj).join(', ')}`);
    }
  }
  console.log(`${nettoyes} marché${nettoyes > 1 ? 's' : ''} nettoyé${nettoyes > 1 ? 's' : ''} sur ${tous.length}.`);
}

principal()
  .catch((e) => { console.error((e as Error).message); process.exitCode = 1; })
  .finally(() => client.close());
