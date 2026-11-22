// Partie 21.3 — Verrou d'accès à la base PGlite
// PGlite ne gère qu'UN seul processus à la fois sur un dossier de données : le serveur pose un verrou
// pendant qu'il tourne, et les scripts (seed, import) refusent de s'exécuter en parallèle.
import fs from 'node:fs';
import path from 'node:path';
import { dossierData } from '@backend/db/index';

export const fichierVerrou = path.join(dossierData, 'serveur.lock');

export function poserVerrou(): void {
  fs.writeFileSync(fichierVerrou, JSON.stringify({ pid: process.pid, depuis: new Date().toISOString() }));
}

export function leverVerrou(): void {
  fs.rmSync(fichierVerrou, { force: true });
}

/** Lance une erreur explicite si le serveur semble utiliser la base (sauf --force). */
export function exigerBaseLibre(forcer = false): void {
  if (forcer || !fs.existsSync(fichierVerrou)) return;
  throw new Error(
    `Le serveur utilise la base (${fichierVerrou}). Arrêtez-le d'abord ` +
    '(docker compose stop app, ou Ctrl+C sur npm run dev:backend). ' +
    "Si le serveur s'est arrêté brutalement, relancez avec --force."
  );
}
