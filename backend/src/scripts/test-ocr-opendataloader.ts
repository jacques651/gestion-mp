// Test de faisabilité — Numérisation des DAO avec OpenDataLoader PDF (@opendataloader/pdf)
// Script autonome : aucune route ni interface modifiée. À lancer en local (hors Docker).
//
// Prérequis : Node.js 22.13 ou plus, Java 11 ou plus (le moteur est une application Java).
// Deux modes :
//  - natif (défaut) : moteur Java seul, hors-ligne, pour les PDF dont le texte est sélectionnable ;
//  - --hybrid : moteur hybride « docling-fast » pour les scans. Il exige un serveur Python local, démarré à part :
//      pip install "opendataloader-pdf[hybrid]"
//      opendataloader-pdf-hybrid --port 5002 --force-ocr --ocr-lang fr
//    (l'OCR forcé et la langue française se règlent sur ce serveur, pas dans l'appel Node.)
//
// Usage : npm run test:ocr:opendataloader -- data/test-dao.pdf
//         npm run test:ocr:opendataloader -- data/test-dao-scanne.pdf --hybrid [--url http://localhost:5002]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { convert } from '@opendataloader/pdf';

const args = process.argv.slice(2);
const hybride = args.includes('--hybrid');
const iUrl = args.indexOf('--url');
const urlServeur = iUrl >= 0 ? args[iUrl + 1] : 'http://localhost:5002';
const fichierArg = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--url');

if (!fichierArg) {
  console.error('Usage : npm run test:ocr:opendataloader -- <chemin du PDF> [--hybrid] [--url http://localhost:5002]');
  process.exit(1);
}
// Chemin relatif au dossier où la commande a été tapée (npm exécute le script depuis backend/)
const fichier = path.resolve(process.env.INIT_CWD ?? process.cwd(), fichierArg);
if (!fs.existsSync(fichier)) {
  console.error(`Fichier introuvable : ${fichier} (PDF de test : npm run test:ocr:generer)`);
  process.exit(1);
}

// ---------------------------------------------------------------------------------------------
// Lecture du JSON produit : les tableaux sont les nœuds { type: 'table', rows: [{ cells: [{ kids: [...] }] }] }
// ---------------------------------------------------------------------------------------------
type Noeud = { type?: string; content?: string; kids?: Noeud[]; rows?: { cells: Noeud[] }[]; 'page number'?: number; [k: string]: unknown };

function trouverTableaux(n: unknown, acc: Noeud[] = []): Noeud[] {
  if (Array.isArray(n)) n.forEach((x) => trouverTableaux(x, acc));
  else if (n && typeof n === 'object') {
    const o = n as Noeud;
    if (o.type === 'table') acc.push(o);
    else Object.values(o).forEach((v) => trouverTableaux(v, acc)); // pas de tableaux imbriqués comptés deux fois
  }
  return acc;
}

/** Texte d'une cellule = contenu de tous ses descendants. */
function texte(n: Noeud): string {
  const propre = typeof n.content === 'string' ? n.content : '';
  const enfants = (n.kids ?? []).map(texte).filter(Boolean).join(' ');
  return [propre, enfants].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/** Tableau JSON → Markdown (pour vérifier la structure lignes / colonnes). */
function versMarkdown(t: Noeud): string {
  const lignes = (t.rows ?? []).map((r) => r.cells.map((c) => texte(c).replace(/\|/g, '\\|')));
  if (!lignes.length) return '(tableau vide)';
  const n = Math.max(...lignes.map((l) => l.length));
  const complet = lignes.map((l) => [...l, ...Array(n - l.length).fill('')]);
  return [complet[0], Array(n).fill('---'), ...complet.slice(1)].map((l) => `| ${l.join(' | ')} |`).join('\n');
}

// ---------------------------------------------------------------------------------------------
const sortie = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-odl-'));
const debut = Date.now();
try {
  await convert([fichier], {
    outputDir: sortie,
    format: 'markdown,json',
    quiet: true,
    ...(hybride ? { hybrid: 'docling-fast', hybridUrl: urlServeur, hybridTimeout: '300000' } : {}),
  });
  const duree = ((Date.now() - debut) / 1000).toFixed(1);
  const base = path.basename(fichier, path.extname(fichier));
  const markdown = fs.readFileSync(path.join(sortie, `${base}.md`), 'utf8');
  const json = JSON.parse(fs.readFileSync(path.join(sortie, `${base}.json`), 'utf8'));
  const tableaux = trouverTableaux(json.kids ?? json);

  console.log('='.repeat(72));
  console.log(`Fichier : ${fichier}`);
  console.log(`Mode    : ${hybride ? `hybride docling-fast (${urlServeur})` : 'natif Java (hors-ligne)'} · ${duree} s`);
  console.log('='.repeat(72));
  console.log('\nTEXTE EXTRAIT (Markdown)\n' + '-'.repeat(72));
  console.log(markdown.trim() || '(aucun texte : PDF scanné ? essayez --hybrid)');
  console.log(`\nTABLEAUX DÉTECTÉS (JSON) : ${tableaux.length}`);
  tableaux.forEach((t, i) => {
    console.log(`\n--- Tableau ${i + 1} (page ${t['page number'] ?? '?'}, ${t['number of rows'] ?? t.rows?.length} lignes x ${t['number of columns'] ?? '?'} colonnes) ---`);
    console.log(versMarkdown(t));
  });
} catch (e) {
  console.error(`\nÉchec de la conversion : ${(e as Error).message}`);
  console.error(hybride
    ? `Le serveur hybride répond-il sur ${urlServeur} ? (opendataloader-pdf-hybrid --port 5002 --force-ocr --ocr-lang fr)`
    : 'Java 11 ou plus est-il installé et dans le PATH ? (java -version)');
  process.exitCode = 1;
} finally {
  fs.rmSync(sortie, { recursive: true, force: true });
}
