// Partie 13.5 — Jeu d'essai de la mercuriale (OUAGADOUGOU, 2026)
// 1. écrit data/mercuriale-sample.csv ; 2. l'importe dans mercuriale_prix via Drizzle (même code que l'import de l'interface).
// Usage : npm run seed:mercuriale            (développement, serveur arrêté)
//         node backend/dist/scripts/seed-mercuriale.js   (dans le conteneur, serveur arrêté)
import { client, initDB } from '@backend/db/index';
import { exigerBaseLibre } from '@backend/db/verrou';
import { ANNEE_EXEMPLE, EPICENTRE_EXEMPLE, importerMercurialeExemple } from '@backend/scripts/mercuriale-exemple';

async function principal(): Promise<void> {
  exigerBaseLibre(process.argv.includes('--force'));
  await initDB();
  const { fichier, resume: r } = await importerMercurialeExemple();
  console.log(`CSV généré : ${fichier}`);
  console.log(`${r.inseres + r.misAJour} articles importés (${r.inseres} nouveaux, ${r.misAJour} mis à jour) pour ${EPICENTRE_EXEMPLE} ${ANNEE_EXEMPLE}.`);
  if (r.erreurs.length) console.log('Erreurs :', r.erreurs.join(' | '));
}

principal()
  .catch((e) => { console.error((e as Error).message); process.exitCode = 1; })
  .finally(() => client.close());
