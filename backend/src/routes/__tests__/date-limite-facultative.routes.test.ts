// Date limite de dépôt facultative : création sans date, saisie ultérieure, documents générés
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { echeance } from '@domain/rules/filtres-soumissions.rules';
import { dateReference } from '@domain/utils/texte';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-datelim-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
const base = { numeroDao: 'DPX N°2026-009', autoriteContractante: 'Mairie de Kaya', objetMarche: 'Travaux', epicentreExecution: 'OUAGADOUGOU', montantCautionExige: 100000, utiliserMercuriale: false };

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [e] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-DL' }).returning();
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: e.id, role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['checklist', 'checklistRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Date limite de dépôt facultative', () => {
  it('crée un marché sans date, puis la renseigne via les paramètres', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/marches', payload: base });
    expect(r.statusCode).toBe(201);
    const m = r.json();
    expect(m.dateLimiteDepot).toBeNull();
    expect((await app.inject({ method: 'GET', url: `/api/marches/${m.id}/checklist` })).statusCode).toBe(200);
    const futur = `${new Date().getFullYear() + 1}-03-10T09:00`;
    const p = await app.inject({ method: 'PUT', url: `/api/marches/${m.id}/parametres`, payload: { dateLimiteDepot: futur } });
    expect(p.statusCode).toBe(200);
    expect(p.json().dateLimiteDepot).toMatch(/-03-10/);
  });
  it('refuse toujours une date passée ou invalide si elle est saisie', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/marches', payload: { ...base, dateLimiteDepot: '2000-01-01' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/marches', payload: { ...base, dateLimiteDepot: 'demain' } })).statusCode).toBe(400);
  });
  it('règles : sans date, aucune urgence et date du jour comme référence', () => {
    expect(echeance(null)).toBe('A_VENIR');
    expect(dateReference(null, new Date('2026-11-29T10:00:00Z'))).toBe('2026-11-29');
    expect(dateReference('2027-01-15T09:00:00Z')).toBe('2027-01-15');
  });
});
