// Lot 7 · Routes du laboratoire de prix : saisie par ligne, report dans le devis, taux de l'entreprise, isolation
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-labo-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0; let b = 0; let marcheId = 0; let ligneId = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-LB' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-LB2' }).returning();
  a = ea.id; b = eb.id;
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['laboratoire-prix', 'laboratoirePrixRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-030', autoriteContractante: 'Commune', objetMarche: 'Fourniture de groupes électrogènes',
    epicentreExecution: 'OUAGADOUGOU', montantCautionExige: 1000, utiliserMercuriale: false } })).json().id;
  ligneId = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { designation: 'Groupe électrogène 100 KVA', quantite: 2, prixUnitaireHT: 0 } })).json().id;
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Laboratoire de prix', () => {
  it('propose la catégorie, calcule et reporte le prix final dans le devis', async () => {
    const l = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/laboratoire` })).json();
    expect(l.lignes[0]).toMatchObject({ categorieProposee: 'GROUPES', entree: null });
    const r = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/laboratoire/${ligneId}`, payload: { categorie: 'GROUPES', prixAchat: 10_000_000, autresFrais: 250_000, margePct: 15 } })).json();
    expect(r.calcul.prixFinal).toBe(14_771_750);
    const detail = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}` })).json();
    expect(detail.lignes[0].prixUnitaireHT).toBe(14_771_750);
    // Prix retenu (arrondi) : c'est lui qui part dans le devis
    await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/laboratoire/${ligneId}`, payload: { categorie: 'GROUPES', prixAchat: 10_000_000, autresFrais: 250_000, margePct: 15, prixRetenu: 15_000_000 } });
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}` })).json().lignes[0].prixUnitaireHT).toBe(15_000_000);
  });
  it('taux propres à l’entreprise, saisies invalides refusées, isolation', async () => {
    const t = (await app.inject({ method: 'GET', url: '/api/laboratoire/taux' })).json();
    const g = t.find((x: { code: string }) => x.code === 'GROUPES');
    const maj = (await app.inject({ method: 'PUT', url: '/api/laboratoire/taux', payload: { ...g, droitDouanePct: 5 } })).json();
    expect(maj.find((x: { code: string }) => x.code === 'GROUPES').droitDouanePct).toBe(5);
    expect((await app.inject({ method: 'GET', url: '/api/laboratoire/taux', headers: en(b) })).json().find((x: { code: string }) => x.code === 'GROUPES').droitDouanePct).toBe(10);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/laboratoire/${ligneId}`, payload: { categorie: 'XYZ', prixAchat: 1, margePct: 1 } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/laboratoire/${ligneId}`, payload: { categorie: 'GROUPES', prixAchat: -1, margePct: 1 } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/laboratoire`, headers: en(b) })).statusCode).toBe(404);
  });
});
