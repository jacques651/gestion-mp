// Partie 21.2 · Construction de GestionMP.exe (Node.js + serveur + pages + PGlite dans un seul fichier, via @yao-pkg/pkg)
// 1. esbuild regroupe le serveur ET ses dépendances en un fichier CommonJS (pkg gère mal les modules ESM) ;
// 2. les fichiers non JavaScript (WASM et données PGlite, polices PDF, pages, JAR de l'import DAO) sont copiés à côté ;
// 3. pkg emballe le tout avec Node.js 22 pour Windows 64 bits.
// Usage : node scripts/build-exe.mjs [--cible node22-win-x64] [--sortie GestionMP.exe]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(racine, 'backend', 'package.json'));
const arg = (nom, defaut) => { const i = process.argv.indexOf(nom); return i > 0 ? process.argv[i + 1] : defaut; };
const cible = arg('--cible', 'node22-win-x64');
const sortie = path.resolve(racine, arg('--sortie', 'GestionMP.exe'));
const travail = path.join(racine, 'build-exe');
const dist = path.join(travail, 'dist');
/** Dossier d'un paquet installé (backend/node_modules, sinon node_modules de la racine des espaces de travail). */
const dossierModule = (nom) => {
  const d = [path.join(racine, 'backend', 'node_modules', nom), path.join(racine, 'node_modules', nom)].find((x) => fs.existsSync(x));
  if (!d) throw new Error(`Paquet introuvable : ${nom} (lancez npm install).`);
  return d;
};

fs.rmSync(travail, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

// 1. Regroupement du serveur (toutes dépendances incluses). Le serveur utilise « await » au premier niveau,
// impossible en CommonJS : esbuild produit d'abord un module ESM, converti ensuite en CommonJS exécuté
// dans une fonction asynchrone (seuls les modules intégrés de Node restent importés).
const esbuild = require('esbuild');
await esbuild.build({
  entryPoints: [path.join(racine, 'backend/src/server.ts')],
  outfile: path.join(dist, 'server.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node22',
  tsconfig: path.join(racine, 'tsconfig.json'),
  // import.meta.url : remplacé par l'URL du fichier regroupé (calculée dans l'enveloppe CommonJS)
  define: { 'import.meta.url': '__gmpUrlModule' },
  plugins: [{
    // PDF : pdfkit charge ses polices standard par un require dynamique (« #standard-fonts/… ») introuvable une fois
    // regroupé ; chaque police devient un require statique, intégré au fichier unique.
    name: 'polices-pdfkit',
    setup(b) {
      b.onLoad({ filter: /pdfkit[\\/]js[\\/]pdfkit[^\\/]*\.(m?js)$/ }, async (a) => ({
        contents: fs.readFileSync(a.path, 'utf8').replace(/require\$1\('#standard-fonts\/(\w+)'\)/g, "require('./standard-fonts/$1.cjs')"),
        loader: 'js',
      }));
    },
  }, {
    // Import DAO : le JAR d'OpenDataLoader ne peut pas être lancé depuis l'intérieur du .exe ;
    // son chemin devient configurable (GMP_ODL_JAR) et le serveur l'extrait au démarrage dans data/runtime/.
    name: 'jar-opendataloader',
    setup(b) {
      b.onLoad({ filter: /@opendataloader[\\/]pdf[\\/]dist[\\/]index\.js$/ }, async (a) => ({
        contents: fs.readFileSync(a.path, 'utf8').replace('path.join(__dirname2, "..", "lib", JAR_NAME)', '(process.env.GMP_ODL_JAR || path.join(__dirname2, "..", "lib", JAR_NAME))'),
        loader: 'js',
      }));
    },
  }],
  logLevel: 'warning',
}).catch(() => process.exit(1));

/** « import X from "node:fs" », « import * as X », « import { a as b } » → équivalents require(). */
function versCommonJs(source) {
  const lignes = source.split('\n');
  const requires = [];
  const corps = [];
  for (const l of lignes) {
    const m = l.match(/^import\s+(.+?)\s+from\s+"([^"]+)";\s*$/) ?? l.match(/^import\s+"([^"]+)";\s*$/);
    if (!m) { corps.push(l); continue; }
    if (m.length === 2) { requires.push(`require(${JSON.stringify(m[1])});`); continue; }
    const [, clause, mod] = m;
    const req = `require(${JSON.stringify(mod)})`;
    const parties = clause.match(/^(?:([\w$]+)\s*,?\s*)?(?:\*\s+as\s+([\w$]+))?(?:\{([^}]*)\})?$/);
    if (!parties) throw new Error(`Import non converti : ${l}`);
    const [, defaut, espace, nommes] = parties;
    if (defaut) requires.push(`const ${defaut} = ${req};`);
    if (espace) requires.push(`const ${espace} = ${req};`);
    if (nommes) requires.push(`const { ${nommes.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/^([\w$]+)\s+as\s+([\w$]+)$/, '$1: $2')).join(', ')} } = ${req};`);
  }
  if (corps.some((l) => /^export\s/.test(l))) throw new Error('Exports inattendus dans le serveur regroupé.');
  return [
    "'use strict';",
    "const __gmpUrlModule = require('node:url').pathToFileURL(__filename).href;",
    "process.env.NODE_ENV = process.env.NODE_ENV || 'production';",
    ...requires,
    '(async () => {',
    ...corps,
    '})().catch((e) => { console.error(e); process.exit(1); });',
  ].join('\n');
}
fs.writeFileSync(path.join(dist, 'server.cjs'), versCommonJs(fs.readFileSync(path.join(dist, 'server.mjs'), 'utf8')));
fs.rmSync(path.join(dist, 'server.mjs'));

// 2. Fichiers non JavaScript, aux chemins où le code regroupé les cherche
const copier = (de, vers) => { fs.mkdirSync(path.dirname(vers), { recursive: true }); fs.cpSync(de, vers, { recursive: true }); };
const pglite = path.join(dossierModule('@electric-sql/pglite'), 'dist');
for (const f of fs.readdirSync(pglite).filter((x) => /\.(wasm|data)$/.test(x))) copier(path.join(pglite, f), path.join(dist, f));
copier(path.join(dossierModule('pdfkit'), 'js', 'data'), path.join(dist, 'data'));            // polices standard des PDF
copier(path.join(racine, 'backend', 'public'), path.join(travail, 'public'));                   // pages (frontend compilé)
copier(path.join(dossierModule('@opendataloader/pdf'), 'lib'), path.join(travail, 'lib'));     // JAR de l'import DAO

// 3. Node.js de base pour la cible : téléchargé par NOS soins (reprise après coupure, empreinte vérifiée).
// Sans cela, pkg recompile Node.js depuis ses sources quand le téléchargement est coupé (Python, Visual Studio,
// des heures de compilation) : ce cas est désormais impossible, le script s'arrête avec un message clair.
async function preparerNodeDeBase() {
  const dossierFetch = [path.join(racine, 'node_modules', '@yao-pkg', 'pkg-fetch'), path.join(racine, 'node_modules', '@yao-pkg', 'pkg', 'node_modules', '@yao-pkg', 'pkg-fetch')]
    .find((d) => fs.existsSync(d));
  if (!dossierFetch) return; // pkg gérera seul (ancienne version)
  const { getNodeVersion } = require(path.join(dossierFetch, 'lib-es5', 'index.js'));
  const places = require(path.join(dossierFetch, 'lib-es5', 'places.js'));
  const { EXPECTED_HASHES } = require(path.join(dossierFetch, 'lib-es5', 'expected.js'));
  const version = JSON.parse(fs.readFileSync(path.join(dossierFetch, 'package.json'), 'utf8')).version;
  const [, plateforme, arch] = cible.match(/^node\d+-(\w+)-(\w+)$/) ?? [];
  const nodeVersion = getNodeVersion(cible.split('-')[0]);
  const local = places.localPlace({ from: 'fetched', arch, nodeVersion, platform: plateforme, version });
  const distant = places.remotePlace({ arch, nodeVersion, platform: plateforme, version });
  const attendu = EXPECTED_HASHES[distant.name];
  const empreinte = (f) => require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  if (fs.existsSync(local) && empreinte(local) === attendu) { console.log(`Node.js de base déjà en cache : ${path.basename(local)}`); return; }

  const url = `https://github.com/yao-pkg/pkg-fetch/releases/download/${distant.tag}/${distant.name}`;
  const partiel = `${local}.part`;
  fs.mkdirSync(path.dirname(local), { recursive: true });
  console.log(`Téléchargement de Node.js de base (${distant.name}, environ 50 Mo ; reprise automatique en cas de coupure)`);
  const curl = process.platform === 'win32' ? 'curl.exe' : 'curl';
  for (let essai = 1; essai <= 15; essai++) {
    try {
      execFileSync(curl, ['-L', '-C', '-', '--retry', '5', '--retry-delay', '5', '--speed-limit', '500', '--speed-time', '60', '-o', partiel, url], { stdio: 'inherit' });
      break;
    } catch {
      if (essai === 15) throw new Error('Téléchargement de Node.js impossible : vérifiez la connexion puis relancez build.bat (le téléchargement reprendra là où il s\'est arrêté).');
      console.log(`Coupure, reprise ${essai}/15...`);
    }
  }
  if (attendu && empreinte(partiel) !== attendu) {
    fs.rmSync(partiel, { force: true });
    throw new Error('Node.js téléchargé corrompu : relancez build.bat.');
  }
  fs.renameSync(partiel, local);
  if (process.platform !== 'win32') fs.chmodSync(local, 0o755);
}
try { await preparerNodeDeBase(); } catch (e) { console.error(`\nERREUR : ${e.message}`); process.exit(1); }

// 3. Emballage pkg (configuration propre au dossier de travail)
fs.writeFileSync(path.join(travail, 'package.json'), JSON.stringify({
  name: 'gestion-mp-exe', version: '1.0.0', bin: 'dist/server.cjs',
  pkg: { assets: ['dist/*.wasm', 'dist/*.data', 'dist/data/**/*', 'public/**/*', 'lib/*.jar'], targets: [cible] },
}, null, 2));
// pkg lancé directement avec Node (sans passer par un shell : arguments transmis tels quels)
const pkgCli = path.join(racine, 'node_modules', '@yao-pkg', 'pkg', 'lib-es5', 'bin.js');
const argsPkg = [travail, '--targets', cible, '--output', sortie, '--compress', 'GZip', '--no-bytecode', '--public-packages', '*', '--public'];
if (fs.existsSync(pkgCli)) execFileSync(process.execPath, [pkgCli, ...argsPkg], { stdio: 'inherit' });
else execFileSync('pkg', argsPkg, { stdio: 'inherit', shell: process.platform === 'win32' });
console.log(`\nExécutable créé : ${sortie} (${Math.round(fs.statSync(sortie).size / 1024 / 1024)} Mo)`);
