// Partie 15.1 · Point d'entrée du serveur Fastify (API + frontend statique)
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { attendreAvantFermeture, bandeauDemarrage, estDoubleClic, garderFenetreOuverte, ouvrirNavigateur } from '@backend/lancement';
import { initDB, dossierData, client, instanceDejaOuverte } from '@backend/db/index';
import { leverVerrou, poserVerrou } from '@backend/db/verrou';
import { authRoutes } from '@backend/routes/auth.routes';
import { entrepriseRoutes } from '@backend/routes/entreprise.routes';
import { debourseRoutes } from '@backend/routes/debourse.routes';
import { groupementsRoutes } from '@backend/routes/groupements.routes';
import { daoImportRoutes } from '@backend/routes/dao-import.routes';
import { donneesRequisesRoutes } from '@backend/routes/donnees-requises.routes';
import { expertsRoutes } from '@backend/routes/experts.routes';
import { archivesRoutes } from '@backend/routes/archives.routes';
import { checklistRoutes } from '@backend/routes/checklist.routes';
import { controlesTechniqueRoutes } from '@backend/routes/controles-technique.routes';
import { laboratoirePrixRoutes } from '@backend/routes/laboratoire-prix.routes';
import { historiqueFichiersRoutes } from '@backend/routes/historique-fichiers.routes';
import { lettreDaoRoutes } from '@backend/routes/lettre-dao.routes';
import { modelesDaoRoutes } from '@backend/routes/modeles-dao.routes';
import { validationRoutes } from '@backend/routes/validation.routes';
import { referencesRoutes } from '@backend/routes/references.routes';
import { pageGardeRoutes } from '@backend/routes/page-garde.routes';
import { licenceRoutes, exigerLicence } from '@backend/routes/licence.routes';
import { authentifier } from '@backend/middlewares/auth.middleware';
import { obtenirSecret } from '@backend/services/securite.service';
import { insererExempleSiVide } from '@backend/db/seed';
import { offresRoutes } from '@backend/routes/offres.routes';
import { mercurialeRoutes } from '@backend/routes/mercuriale.routes';
import { lettresRoutes } from '@backend/routes/lettres.routes';
import { secopRoutes } from '@backend/routes/secop.routes';
import { marchesRoutes } from '@backend/routes/marches.routes';

// Partie 21.2 · Dans GestionMP.exe : port 8080, accès depuis ce poste seulement, navigateur ouvert au démarrage
const DANS_EXECUTABLE = !!(process as { pkg?: unknown }).pkg;
// Partie 21.2 · Double-clic sur GestionMP.exe : fenêtre gardée ouverte et toute erreur reste lisible
const DOUBLE_CLIC = estDoubleClic(process.env, process.stdout.isTTY, DANS_EXECUTABLE);
if (DOUBLE_CLIC) {
  process.on('uncaughtException', (e) => attendreAvantFermeture(`GESTION_MP n'a pas pu démarrer : ${e.message}`));
  process.on('unhandledRejection', (e) => attendreAvantFermeture(`GESTION_MP n'a pas pu démarrer : ${(e as Error)?.message ?? String(e)}`));
}
const PORT = Number(process.env.PORT ?? (DANS_EXECUTABLE ? 8080 : 3001));
const app = Fastify({ logger: true });

// Partie 21.2 · GestionMP.exe : l'intérieur du .exe est inaccessible aux programmes externes (Java).
// Le JAR de l'import DAO est donc copié dans data/runtime/ au premier démarrage, et un Java portable
// placé à côté du .exe (dossier runtime/java) est utilisé en priorité.
if (DANS_EXECUTABLE) {
  try {
    const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../lib/opendataloader-pdf-cli.jar');
    const cible = path.join(dossierData, 'runtime', 'opendataloader-pdf-cli.jar');
    if (fs.existsSync(source) && (!fs.existsSync(cible) || fs.statSync(cible).size !== fs.statSync(source).size)) {
      fs.mkdirSync(path.dirname(cible), { recursive: true });
      fs.writeFileSync(cible, fs.readFileSync(source));
    }
    process.env.GMP_ODL_JAR = cible;
    const javaPortable = path.join(path.dirname(process.execPath), 'runtime', 'java', 'bin');
    if (fs.existsSync(javaPortable)) process.env.PATH = `${javaPortable}${path.delimiter}${process.env.PATH ?? ''}`;
  } catch (e) {
    app.log.warn({ err: e }, "Import DAO : préparation du moteur Java impossible (l'import des PDF sera indisponible).");
  }
}

await app.register(cors, { origin: true });
// Partie 22 · Clé JWT (fichier data/jwt-secret généré en production si JWT_SECRET absent)
obtenirSecret(dossierData);

// Partie 23 · Licence : écran d'activation accessible, tout le reste de l'API verrouillé sans licence
app.addHook('onRequest', exigerLicence);
await app.register(licenceRoutes);

// Routes publiques : authentification
await app.register(authRoutes);

// Routes protégées : jeton obligatoire sur tout ce périmètre
await app.register(async (protege) => {
  protege.addHook('preHandler', authentifier);
  await protege.register(offresRoutes);
  await protege.register(mercurialeRoutes);
  await protege.register(lettresRoutes);
  await protege.register(secopRoutes);
  await protege.register(marchesRoutes);
  await protege.register(entrepriseRoutes);
  await protege.register(debourseRoutes);
  await protege.register(groupementsRoutes);
  await protege.register(daoImportRoutes);
  await protege.register(donneesRequisesRoutes);
  await protege.register(expertsRoutes);
  await protege.register(pageGardeRoutes);
  // Partie 8 et 10 · Marchés similaires et matériel
  await protege.register(referencesRoutes);
  // Étape 1 · Checklist du dossier et alertes de complétude
  await protege.register(checklistRoutes);
  // Lot 6 · Fiches techniques par fourniture et personnel exigé par le DAO
  await protege.register(controlesTechniqueRoutes);
  // Lot 7 · Laboratoire de prix
  await protege.register(laboratoirePrixRoutes);
  // Historique des fichiers importés (DAO, mercuriales)
  await protege.register(historiqueFichiersRoutes);
  // Lettre de soumission conforme au modèle du DAO
  await protege.register(lettreDaoRoutes);
  await protege.register(modelesDaoRoutes);
  // Lot 4 · Équipe et circuit de validation des dossiers
  await protege.register(validationRoutes);
  // Archives · Dossiers montés enregistrés et DAO d'origine
  await protege.register(archivesRoutes);
});

// Contrôle de santé
app.get('/api/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

// Partie 21.3 · Arrêt propre en mode portable : Windows n'envoie pas SIGTERM à un processus Node.
// Réservé au poste local, avec un jeton aléatoire écrit dans data/arret.jeton à chaque démarrage.
const jetonArret = crypto.randomBytes(24).toString('hex');
fs.mkdirSync(dossierData, { recursive: true });
fs.writeFileSync(path.join(dossierData, 'arret.jeton'), jetonArret, { mode: 0o600 });
app.post('/api/health/arret', async (req, reply) => {
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip);
  const recu = Buffer.from(String(req.headers['x-jeton-arret'] ?? ''));
  const attendu = Buffer.from(jetonArret);
  if (!local || recu.length !== attendu.length || !crypto.timingSafeEqual(recu, attendu)) {
    return reply.code(403).send({ erreur: 'Arrêt refusé.' });
  }
  setImmediate(() => void arreter('arrêt local'));
  return { arret: true };
});

// Partie 20.4 · Frontend compilé (backend/public), présent après `npm run build`.
// Depuis src/ (dev) ou dist/ (prod), public/ est toujours le dossier frère.
const dossierPublic = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
if (fs.existsSync(path.join(dossierPublic, 'index.html'))) {
  await app.register(fastifyStatic, { root: dossierPublic });

  // Catch-all : toute route non-API renvoie index.html (navigation React côté client)
  app.setNotFoundHandler((req, reply) => {
    if (req.method === 'GET' && !req.url.startsWith('/api')) {
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({ erreur: `Route introuvable : ${req.method} ${req.url}` });
  });
}

/** Port libre sur ce poste (127.0.0.1), ou null s'il est déjà pris. */
function portLibre(port: number): Promise<boolean> {
  return new Promise((ok) => {
    const t = net.createServer().once('error', () => ok(false)).once('listening', () => t.close(() => ok(true)));
    t.listen(port, '127.0.0.1');
  });
}

/**
 * Partie 21.2 · GestionMP.exe :
 * 1. déjà lancé depuis CE dossier (verrou de la base tenu par un processus vivant) : on rouvre le navigateur et on s'arrête,
 *    sans jamais ouvrir la base une seconde fois ;
 * 2. sinon, 8080 pris par un AUTRE programme (ancienne version Docker, kit portable…) : premier port libre de 8081 à 8099,
 *    pour ne pas afficher par erreur l'autre logiciel. Le port retenu est noté dans data/port.txt.
 */
async function preparerExecutable(): Promise<number | null> {
  const fichierPort = path.join(dossierData, 'port.txt');
  // Partie 21.3 · Verrou pris dès l'ouverture du module de la base (db/index.ts), avant PGlite
  if (instanceDejaOuverte) {
    // Le premier exécutable peut être encore en train de démarrer : on attend son port (15 s au plus)
    for (let i = 0; i < 30 && !fs.existsSync(fichierPort); i++) await new Promise((ok) => setTimeout(ok, 500));
    const port = Number(fs.existsSync(fichierPort) ? fs.readFileSync(fichierPort, 'utf8').trim() : '') || PORT;
    // Partie 21.2 · Double-clic répété : aucun crash, simple ouverture d'un onglet sur l'instance existante
    console.log(`GESTION_MP est déjà en cours d'exécution. Ouverture du navigateur... (http://localhost:${port})`);
    ouvrirNavigateur(`http://localhost:${port}`);
    return null;
  }
  for (let port = PORT; port < PORT + 20; port++) {
    if (await portLibre(port)) {
      if (port !== PORT) console.log(`Le port ${PORT} est utilisé par un autre programme : GESTION_MP utilise le port ${port}.`);
      fs.writeFileSync(fichierPort, String(port));
      return port;
    }
  }
  throw new Error(`Aucun port libre entre ${PORT} et ${PORT + 19}.`);
}

async function demarrer(): Promise<void> {
  try {
    let port = PORT;
    if (DANS_EXECUTABLE && !process.env.PORT) {
      const p = await preparerExecutable();
      if (p === null) { setTimeout(() => process.exit(0), 3000); return; }
      port = p;
    }
    await initDB();
    // Premier lancement : article d'exemple si la mercuriale est vide (désactivable : SEED_EXEMPLE=0)
    if (process.env.SEED_EXEMPLE !== '0' && (await insererExempleSiVide())) {
      app.log.info("Mercuriale vide : article d'exemple 12.04 inséré.");
    }
    // HOST=127.0.0.1 (mode portable) : accessible depuis ce poste seulement. Par défaut : tout le réseau local.
    await app.listen({ port, host: process.env.HOST ?? (DANS_EXECUTABLE ? '127.0.0.1' : '0.0.0.0') });
    poserVerrou();
    app.log.info(`Backend démarré sur http://localhost:${port}`);
    // Jamais en développement (pas d'onglet ouvert à chaque rechargement) ; GMP_SANS_NAVIGATEUR=1 pour le désactiver
    if (DANS_EXECUTABLE && process.env.GMP_SANS_NAVIGATEUR !== '1') ouvrirNavigateur(`http://localhost:${port}`);
    // Partie 21.2 · Double-clic : message clair, fenêtre et processus maintenus ouverts
    if (DOUBLE_CLIC) {
      console.log(`\n${bandeauDemarrage(`http://localhost:${port}`)}\n`);
      garderFenetreOuverte();
    }
  } catch (err) {
    app.log.error(err);
    // Double-clic : l'erreur reste affichée au lieu d'une fenêtre qui se ferme aussitôt
    if (DOUBLE_CLIC) return attendreAvantFermeture(`GESTION_MP n'a pas pu démarrer : ${(err as Error).message}`);
    process.exit(1);
  }
}

// Partie 21.3 · Arrêt propre (docker compose stop, Ctrl+C) : base fermée et verrou levé
async function arreter(signal: string): Promise<void> {
  app.log.info(`Arrêt demandé (${signal})`);
  try {
    await app.close();
    await client.close();
  } finally {
    leverVerrou();
    fs.rmSync(path.join(dossierData, 'arret.jeton'), { force: true });
    process.exit(0);
  }
}
process.once('SIGINT', () => void arreter('SIGINT'));
process.once('SIGTERM', () => void arreter('SIGTERM'));
// Partie 21.3 · Fenêtre de l'exécutable fermée (croix) : Windows envoie SIGHUP, la base est fermée proprement
// avant l'arrêt (un arrêt brutal pouvait laisser les index du catalogue incohérents)
process.once('SIGHUP', () => void arreter('SIGHUP'));

demarrer();
