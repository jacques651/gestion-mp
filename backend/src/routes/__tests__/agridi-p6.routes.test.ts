// Partie 6 et 13.4 · Paramètres de prix d'un marché (prix libres, prévisionnel, coefficients OAB) et aperçu de mercuriale
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-agridi-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0;
let b = 0;
let marcheId = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'A SARL', ifu: 'IFU-A' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B SARL', ifu: 'IFU-B' }).returning();
  a = ea.id; b = eb.id;
  await dbMod.db.insert(s.mercurialePrix).values({ codeArticle: '01.01', designation: 'Ciment', unite: 'T', epicentre: 'OUAGADOUGOU', anneeVersion: 2026, prixMinimum: '90000', prixMoyen: '95000', prixMaximum: '100000' });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  await app.register((await import('@backend/routes/marches.routes')).marchesRoutes);
  await app.register((await import('@backend/routes/mercuriale.routes')).mercurialeRoutes);
  await app.ready();
  const m = await app.inject({ method: 'POST', url: '/api/marches', headers: en(a), payload: {
    numeroDao: 'DPX N°2026-003', autoriteContractante: 'Commune de Boussouma', objetMarche: 'Travaux', epicentreExecution: 'OUAGADOUGOU',
    dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 800000,
    montantPrevisionnelHT: 25423729, lot: 'Lot 1 : Zanzi', sourceFinancement: 'FMD', utiliserMercuriale: false } });
  expect(m.statusCode).toBe(201);
  marcheId = m.json().id;
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('P6 · Prix libres et paramètres du marché', () => {
  it('le marché garde prévisionnel, lot, financement et coefficients par défaut', async () => {
    const m = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}`, headers: en(a) })).json().marche;
    expect(m).toMatchObject({ utiliserMercuriale: false, montantPrevisionnelHT: 25423729, lot: 'Lot 1 : Zanzi', sourceFinancement: 'FMD', coefOabBas: 0.85, coefOabHaut: 1.15 });
  });

  it('prix libre : ligne sans alerte même hors bornes, numéro et unité du DAO, quantité à 3 décimales', async () => {
    const l = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, headers: en(a),
      payload: { designation: 'Ciment', quantite: 238.913, prixUnitaireHT: 500000, numItem: 'I.2', unite: 'm²' } })).json();
    expect(l).toMatchObject({ numItem: 'I.2', unite: 'm²', quantite: 238.913, alerteMercuriale: 'CONFORME', codeArticle: null });
    const v = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes/verifier`, headers: en(a), payload: { prixUnitaireHT: 1 } })).json();
    expect(v.message).toMatch(/Prix libre/);
  });

  it('réactive la mercuriale, modifie les coefficients ; refuse des valeurs incohérentes', async () => {
    const r = await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/parametres`, headers: en(a), payload: { utiliserMercuriale: true, coefOabBas: 0.95, coefOabHaut: 1.05 } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ utiliserMercuriale: true, coefOabBas: 0.95, coefOabHaut: 1.05 });
    const l = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, headers: en(a), payload: { codeArticle: '01.01', quantite: 1, prixUnitaireHT: 500000 } })).json();
    expect(l.alerteMercuriale).toBe('DEPASSEMENT');
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/parametres`, headers: en(a), payload: { coefOabBas: 1.2, coefOabHaut: 1.1 } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/parametres`, headers: en(a), payload: { montantPrevisionnelHT: -5 } })).statusCode).toBe(400);
  });

  it('isolation : une autre entreprise ne peut pas modifier ce marché (404)', async () => {
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/parametres`, headers: en(b), payload: { utiliserMercuriale: false } })).statusCode).toBe(404);
  });
});

describe('P1 · Aperçu de mercuriale', () => {
  it('renvoie les colonnes reconnues et les lignes sans rien enregistrer', async () => {
    const bnd = '----gmpm';
    const csv = 'Désignation;Unité;Prix Unitaire HT\nSable;m³;7 500\n';
    const r = await app.inject({ method: 'POST', url: '/api/mercuriale/apercu', headers: { 'content-type': `multipart/form-data; boundary=${bnd}` },
      payload: Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="fichier"; filename="merc.csv"\r\nContent-Type: text/csv\r\n\r\n${csv}\r\n--${bnd}--\r\n`) });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ valides: 1, correspondance: { designation: 'Désignation', prixUnique: 'Prix Unitaire HT' } });
    const articles = (await app.inject({ method: 'GET', url: '/api/mercuriale/articles?epicentre=OUAGADOUGOU' })).json();
    expect(articles).toHaveLength(1);
  });
});
