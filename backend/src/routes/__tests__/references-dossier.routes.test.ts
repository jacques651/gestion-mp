// Dossier · documents de référence : DAO obligatoire, mercuriale figée à la création, passage à une version plus récente
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-refd-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0; let b = 0; let marcheId = 0; let v1 = 0; let v2 = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const csv = (p: number) => Buffer.from(`Code;Désignation;Unité;Prix minimum;Prix moyen;Prix maximum\n01.01;Ciment CPA 45;Tonne;${p};${p + 10000};${p + 20000}\n`);

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-RD' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-RD2' }).returning();
  a = ea.id; b = eb.id;
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['checklist', 'checklistRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
  const { importerMercuriale } = await import('@backend/services/mercuriale.service');
  v1 = (await importerMercuriale(csv(80000), 'mercuriale_2025.csv', 'KAYA', 2025)).versionId!;
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-070', autoriteContractante: 'Commune de Kaya', objetMarche: 'Travaux',
    epicentreExecution: 'KAYA', montantCautionExige: 1000 } })).json().id;
  await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { codeArticle: '01.01', quantite: 10, prixUnitaireHT: 95000 } });
  v2 = (await importerMercuriale(csv(100000), 'mercuriale_2026.csv', 'KAYA', 2026)).versionId!;
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Documents de référence du dossier', () => {
  it('la mercuriale qui a guidé le dossier reste la sienne ; une plus récente est proposée', async () => {
    const r = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/references` })).json();
    expect(r.mercuriale).toMatchObject({ id: v1, annee: 2025, nomFichier: 'mercuriale_2025.csv' });
    expect(r.plusRecente).toMatchObject({ id: v2, annee: 2026 });
    expect(r.dao).toEqual({ nom: null, present: false });
    // Contrôle des prix toujours fait sur la mercuriale du dossier (2025 : 95 000 ≤ max 100 000)
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}` })).json().lignes[0].alerteMercuriale).toBe('CONFORME');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/articles-mercuriale` })).json()[0].prixMoyen).toBe(90000);
  });
  it('passage à la mercuriale plus récente : lignes recontrôlées', async () => {
    const r = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/mercuriale`, payload: { versionId: v2 } })).json();
    expect(r.mercuriale.id).toBe(v2);
    expect(r.plusRecente).toBeNull();
    // 2026 : 95 000 < 70 % du moyen (110 000) ? non (77 000) → conforme ; prix moyen relu dans la nouvelle version
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/articles-mercuriale` })).json()[0].prixMoyen).toBe(110000);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/references`, headers: en(b) })).statusCode).toBe(404);
  });
  it('sans DAO, la checklist le réclame', async () => {
    const c = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist` })).json();
    const dao = c.elements.find((x: { code: string }) => x.code === 'DAO');
    expect(dao.statut).toBe('A_COMPLETER');
    expect(dao.message).toContain('sans DAO, pas de dossier');
  });
});
