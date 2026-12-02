// Partie 10 du manuel · Route des données requises : faits réels de l'entreprise connectée, isolation stricte
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-dr-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0;
let b = 0;
const annee = new Date().getFullYear();

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'A SARL', ifu: 'IFU-A', rccm: 'BF-OUA-1', adresse: 'Ouaga' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B SARL', ifu: 'IFU-B' }).returning();
  a = ea.id; b = eb.id;
  await dbMod.db.insert(s.marches).values({ entrepriseId: a, numeroDao: 'AOO N°1', autoriteContractante: 'X', objetMarche: 'Y', epicentreExecution: 'OUAGADOUGOU',
    dateLimiteDepot: new Date(`${annee}-12-31T09:00:00`), montantCautionExige: '1000' });
  await dbMod.db.insert(s.piecesSecop).values((['ASF', 'CNSS', 'AJE', 'DRTSS', 'RCCM', 'CNF']).map((typePiece) => ({ entrepriseId: a, typePiece, dateExpiration: `${annee + 1}-12-31` })));
  await dbMod.db.insert(s.mercurialePrix).values({ codeArticle: '12.04', designation: 'Article', unite: 'U', epicentre: 'OUAGADOUGOU', anneeVersion: annee,
    prixMinimum: '1', prixMoyen: '2', prixMaximum: '3' });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise']), role: 'SOUMISSIONNAIRE' }; });
  await app.register((await import('@backend/routes/donnees-requises.routes')).donneesRequisesRoutes);
  await app.ready();
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

const etat = (id: number) => app.inject({ method: 'GET', url: '/api/donnees-requises', headers: { 'x-entreprise': String(id) } }).then((r) => r.json());

describe('GET /api/donnees-requises', () => {
  it('entreprise A : 4/6 éléments prêts (ni expert ni référence), puis 5/6 avec un expert (références comptées)', async () => {
    expect(await etat(a)).toMatchObject({ prets: 4, total: 6 });
    const dbMod = await import('@backend/db/index');
    const s = await import('@backend/db/schema');
    await dbMod.db.insert(s.experts).values({ entrepriseId: a, nomComplet: 'Awa OUEDRAOGO', postePropose: 'Chef de mission' });
    expect(await etat(a)).toMatchObject({ prets: 5, total: 6 });
  });
  it('entreprise B : ne voit ni le marché ni les pièces de A', async () => {
    const e = await etat(b);
    const s = Object.fromEntries(e.elements.map((x: { cle: string; statut: string }) => [x.cle, x.statut]));
    expect(s).toMatchObject({ dao: 'MANQUANT', mercuriale: 'PRESENT', secop: 'MANQUANT', entreprise: 'MANQUANT', cv: 'MANQUANT' });
    expect(e.prets).toBe(1);
  });
});
