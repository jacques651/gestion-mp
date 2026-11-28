// Partie 21.3 · Démarrage : schéma créé une seule fois, verrou avant ouverture, réparation des types orphelins
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-init-'));
process.env.DATA_DIR = dossier;
let mod: typeof import('@backend/db/index');

beforeAll(async () => { mod = await import('@backend/db/index'); });
afterAll(async () => { await mod.client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('initDB', () => {
  it('appels simultanés : une seule création du schéma, aucune erreur de doublon', async () => {
    await Promise.all([mod.initDB(), mod.initDB(), mod.initDB()]);
    await mod.initDB();
    const r = await mod.client.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_class WHERE relname = 'lettres_generees' AND relkind = 'r'");
    expect(r.rows[0].n).toBe(1);
  });

  it('répare une table interrompue (type orphelin « lettres_generees ») sans toucher aux autres données', async () => {
    await mod.client.exec("INSERT INTO entreprises (raison_sociale, ifu) VALUES ('Témoin', 'IFU-T')");
    // Simulation d'un arrêt brutal : la table disparaît du catalogue, son type composite reste
    await mod.client.exec('DROP TABLE lettres_generees');
    await mod.client.exec('CREATE TABLE lettres_generees (id serial primary key)');
    await mod.client.exec("DELETE FROM pg_class WHERE relname = 'lettres_generees'");
    await expect(mod.client.exec('CREATE TABLE IF NOT EXISTS lettres_generees (id serial primary key)')).rejects.toThrow(/already exists/);
    const retires = await mod.reparerTypesOrphelins(['lettres_generees', 'entreprises']);
    expect(retires.sort()).toEqual(['_lettres_generees', 'lettres_generees']);
    await mod.client.exec('CREATE TABLE IF NOT EXISTS lettres_generees (id serial primary key)');
    expect((await mod.client.query<{ n: number }>("SELECT count(*)::int AS n FROM entreprises WHERE ifu = 'IFU-T'")).rows[0].n).toBe(1);
  });
});

describe('Verrou de démarrage', () => {
  const f = path.join(dossier, 'test.lock');
  it('premier lancement : verrou pris ; autre instance vivante : refus ; verrou périmé : repris', () => {
    fs.rmSync(f, { force: true });
    expect(mod.prendreVerrouDemarrage(f)).toBe(false);
    expect(JSON.parse(fs.readFileSync(f, 'utf8')).pid).toBe(process.pid);
    // Processus vivant différent (le parent de vitest)
    fs.writeFileSync(f, JSON.stringify({ pid: process.ppid }));
    expect(mod.prendreVerrouDemarrage(f)).toBe(true);
    // Processus terminé (pid improbable) ou fichier illisible : verrou repris
    fs.writeFileSync(f, JSON.stringify({ pid: 2_147_483_000 }));
    expect(mod.prendreVerrouDemarrage(f)).toBe(false);
    fs.writeFileSync(f, 'illisible');
    expect(mod.prendreVerrouDemarrage(f)).toBe(false);
  });
});

describe('Réparation du catalogue (arrêt brutal)', () => {
  it('REINDEX des catalogues : copie de sécurité faite, données conservées, schéma recréable', async () => {
    const copie = await mod.reparerCatalogue();
    expect(copie && fs.existsSync(path.join(copie, 'PG_VERSION'))).toBe(true);
    expect((await mod.client.query<{ n: number }>("SELECT count(*)::int AS n FROM entreprises WHERE ifu = 'IFU-T'")).rows[0].n).toBe(1);
    await mod.client.exec('CREATE TABLE IF NOT EXISTS lettres_generees (id serial primary key)');
  });
});
