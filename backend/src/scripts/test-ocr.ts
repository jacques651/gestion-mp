// Test de faisabilité — Numérisation intelligente des DAO (OCR + extraction de tableaux) avec @kreuzberg/node
// N'est relié à aucune route ni à l'interface : script autonome, à lancer en local (hors Docker).
// Prérequis : Node.js 22 ou plus (exigence de @kreuzberg/node), Tesseract OCR installé avec la langue française (fra).
// Usage : npm run test:ocr -- data/test-dao.pdf            (texte natif du PDF + tableaux)
//         npm run test:ocr -- data/test-dao.pdf --ocr      (force l'OCR, comme pour un DAO scanné)
import fs from 'node:fs';
import path from 'node:path';
import { extractFile } from '@kreuzberg/node';

const args = process.argv.slice(2);
const forcerOcr = args.includes('--ocr');
const fichierArg = args.find((a) => !a.startsWith('--'));

if (!fichierArg) {
  console.error('Usage : npm run test:ocr -- <chemin du PDF> [--ocr]');
  process.exit(1);
}

// Chemin relatif au dossier où la commande a été tapée (npm exécute le script depuis backend/)
const fichier = path.resolve(process.env.INIT_CWD ?? process.cwd(), fichierArg);
if (!fs.existsSync(fichier)) {
  console.error(`Fichier introuvable : ${fichier}`);
  console.error('Pour créer le PDF de test : npm run test:ocr:generer');
  process.exit(1);
}

// Configuration demandée : Tesseract, français, détection des tableaux
const config = {
  ocr: {
    backend: 'tesseract',
    language: 'fra',
    tesseractConfig: { enableTableDetection: true },
  },
  forceOcr: forcerOcr,
  useCache: false,
};

const debut = Date.now();
try {
  const r = await extractFile(fichier, null, config);
  const duree = ((Date.now() - debut) / 1000).toFixed(1);

  console.log('='.repeat(72));
  console.log(`Fichier : ${fichier}`);
  console.log(`Mode    : ${forcerOcr ? 'OCR forcé (Tesseract, fra)' : 'texte natif, OCR si nécessaire'} · ${duree} s`);
  console.log('='.repeat(72));

  console.log('\nTEXTE EXTRAIT (content)\n' + '-'.repeat(72));
  console.log(r.content.trim());

  const tableaux = r.tables ?? [];
  console.log(`\nTABLEAUX DÉTECTÉS : ${tableaux.length}`);
  tableaux.forEach((t, i) => {
    console.log(`\n--- Tableau ${i + 1} (page ${t.pageNumber}, ${t.cells.length} lignes x ${t.cells[0]?.length ?? 0} colonnes) ---`);
    console.log(t.markdown.trim());
  });
} catch (e) {
  console.error(`\nÉchec de l'extraction : ${(e as Error).message}`);
  if (forcerOcr) console.error('Vérifiez que Tesseract est installé et que la langue « fra » est disponible (tesseract --list-langs).');
  process.exit(1);
}
