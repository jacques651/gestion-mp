// Historique des fichiers : versions de mercuriale (la plus récente en vigueur), fichiers d'origine, DAO importés
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-hist-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0; let b = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const csv = (p: number) => Buffer.from(`Code;Désignation;Unité;Prix minimum;Prix moyen;Prix maximum\n01.01;Ciment CPA 45;Tonne;${p};${p + 10000};${p + 20000}\n`);

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-HI' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-HI2' }).returning();
  a = ea.id; b = eb.id;
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['mercuriale', 'mercurialeRoutes'], ['historique-fichiers', 'historiqueFichiersRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Historique des mercuriales', () => {
  it('chaque import crée une version ; la plus récente est en vigueur ; les anciennes restent consultables et téléchargeables', async () => {
    const { importerMercuriale, listerVersions } = await import('@backend/services/mercuriale.service');
    const r1 = await importerMercuriale(csv(80000), 'mercuriale_janvier.csv', 'OUAGADOUGOU', 2026);
    const r2 = await importerMercuriale(csv(90000), 'mercuriale_juin.csv', 'OUAGADOUGOU', 2026);
    const v = (await listerVersions()).filter((x) => x.epicentre === 'OUAGADOUGOU');
    expect(v.map((x) => [x.id, x.enVigueur])).toEqual([[r2.versionId, true], [r1.versionId, false]]);
    // La version en vigueur sert au contrôle des prix
    const articles = (await app.inject({ method: 'GET', url: '/api/mercuriale/articles?epicentre=OUAGADOUGOU' })).json();
    expect(articles.map((x: { prixMoyen: number }) => x.prixMoyen)).toEqual([100000]);
    // L'ancienne version reste consultable
    const ancienne = (await app.inject({ method: 'GET', url: `/api/mercuriale/consulter?epicentre=OUAGADOUGOU&annee=2026&version=${r1.versionId}` })).json();
    expect(ancienne.articles[0].prixMoyen).toBe(90000);
    const f = await app.inject({ method: 'GET', url: `/api/mercuriale/versions/${r1.versionId}/fichier` });
    expect(f.statusCode).toBe(200);
    expect(f.body).toContain('80000');
  });
});

describe('Historique des DAO', () => {
  it('conserve chaque DAO importé, le rattache au projet créé, isole les entreprises', async () => {
    const { enregistrerFichier } = await import('@backend/services/fichiers.service');
    const { enregistrerDaoImporte } = await import('@backend/services/historique-fichiers.service');
    const PDF = Buffer.from('%PDF-1.4\n%dao\n');
    const f1 = enregistrerFichier(a, 'dao', PDF) as { nom: string };
    await enregistrerDaoImporte(a, f1.nom, 'DAO_Kaya.pdf', 'DPX N°2026-001');
    // DAO conservé avant l'historique : repris automatiquement
    enregistrerFichier(a, 'dao', PDF);
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-001', autoriteContractante: 'Commune de Kaya', objetMarche: 'Travaux',
      epicentreExecution: 'OUAGADOUGOU', montantCautionExige: 1000, fichierDao: f1.nom, nomFichierDao: 'DAO_Kaya.pdf' } })).json();
    const l = (await app.inject({ method: 'GET', url: '/api/fichiers-importes' })).json();
    expect(l.daos).toHaveLength(2);
    expect(l.daos.find((d: { nomOrigine: string }) => d.nomOrigine === 'DAO_Kaya.pdf')).toMatchObject({ marcheId: m.id, marcheNumero: 'DPX N°2026-001' });
    const id = l.daos[0].id;
    expect((await app.inject({ method: 'GET', url: `/api/fichiers-importes/daos/${id}/fichier` })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/api/fichiers-importes/daos/${id}/fichier`, headers: en(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/fichiers-importes', headers: en(b) })).json().daos).toHaveLength(0);
    // Suppression : refusée pour le DAO d'un dossier, possible sinon (ligne et fichier), isolée par entreprise
    const lie = l.daos.find((d: { nomOrigine: string }) => d.nomOrigine === 'DAO_Kaya.pdf').id;
    const libre = l.daos.find((d: { id: number }) => d.id !== lie).id;
    expect((await app.inject({ method: 'DELETE', url: `/api/fichiers-importes/daos/${lie}` })).statusCode).toBe(409);
    expect((await app.inject({ method: 'DELETE', url: `/api/fichiers-importes/daos/${libre}`, headers: en(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/fichiers-importes/daos/${libre}` })).statusCode).toBe(204);
    const apres = (await app.inject({ method: 'GET', url: '/api/fichiers-importes' })).json().daos;
    expect(apres.map((d: { id: number }) => d.id)).toEqual([lie]);
  });
});
