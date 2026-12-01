// Lot 6 · Routes : fiches techniques par fourniture, personnel exigé, « passer outre », isolation entre entreprises
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-ctrl-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0; let b = 0; let marcheId = 0; let expertA = 0; let expertB = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const PDF = Buffer.from('%PDF-1.4\n%test\n');
const envoi = (contenu: Buffer) => {
  const bnd = '----gmpct';
  return { payload: Buffer.concat([Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="fichier"; filename="fiche.pdf"\r\nContent-Type: application/pdf\r\n\r\n`), contenu, Buffer.from(`\r\n--${bnd}--\r\n`)]),
    headers: { 'content-type': `multipart/form-data; boundary=${bnd}` } };
};
const statut = (c: { elements: { code: string; statut: string; message: string }[] }, code: string) => c.elements.find((x) => x.code === code)!;

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-CT' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-CT2' }).returning();
  a = ea.id; b = eb.id;
  [{ id: expertA }] = await dbMod.db.insert(s.experts).values({ entrepriseId: a, nomComplet: 'OUEDRAOGO Paul', postePropose: 'Chef de chantier' }).returning();
  [{ id: expertB }] = await dbMod.db.insert(s.experts).values({ entrepriseId: b, nomComplet: 'Autre', postePropose: 'X' }).returning();
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['checklist', 'checklistRoutes'], ['controles-technique', 'controlesTechniqueRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-020', autoriteContractante: 'Commune', objetMarche: 'Fourniture de climatiseurs',
    epicentreExecution: 'OUAGADOUGOU', montantCautionExige: 1000, utiliserMercuriale: false, typeProcedure: 'DPX', natureMarche: 'FOURNITURES' } })).json().id;
  await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { designation: 'Climatiseur split 12 000 BTU', quantite: 4, prixUnitaireHT: 350000 } });
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Fiches techniques', () => {
  it('liste reprise du devis, fiche manquante signalée puis jointe', async () => {
    const l = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/fiches-techniques`, payload: { depuisDevis: true } })).json();
    expect(l.map((f: { designation: string }) => f.designation)).toEqual(['Climatiseur split 12 000 BTU']);
    await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/fiches-techniques`, payload: { designations: ['Stabilisateur', 'stabilisateur'] } });
    let c = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist` })).json();
    expect(statut(c, 'FICHES_TECHNIQUES').message).toBe('Fiche technique manquante pour : Climatiseur split 12 000 BTU, Stabilisateur.');
    const fiches = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/fiches-techniques` })).json();
    for (const f of fiches) expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/fiches-techniques/${f.id}/fichier`, ...envoi(PDF) })).statusCode).toBe(201);
    c = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist` })).json();
    expect(statut(c, 'FICHES_TECHNIQUES').statut).toBe('OK');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/fiches-techniques`, headers: en(b) })).statusCode).toBe(404);
  });
});

describe('Personnel exigé', () => {
  it('poste non pourvu, puis affecté ; expert d’une autre entreprise refusé', async () => {
    const p = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/personnel-exige`, payload: { poste: 'Chef de chantier', qualification: 'BTS' } })).json();
    let c = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist` })).json();
    expect(statut(c, 'PERSONNEL').message).toBe('Poste non pourvu : Chef de chantier.');
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/personnel-exige/${p[0].id}`, payload: { expertId: expertB } })).statusCode).toBe(404);
    const r = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/personnel-exige/${p[0].id}`, payload: { expertId: expertA } })).json();
    expect(r[0]).toMatchObject({ expertNom: 'OUEDRAOGO Paul', expertADiplome: false });
    c = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist` })).json();
    expect(statut(c, 'PERSONNEL').statut).toBe('OK');
    expect(statut(c, 'DIPLOMES').message).toContain('OUEDRAOGO Paul (Chef de chantier)');
  });
});

describe('Passer outre', () => {
  it('exige un motif, accepte une pièce incomplète, refuse une pièce en ordre', async () => {
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/checklist/SECOP_ASF`, payload: { statut: 'DEROGATION', motif: '' } })).statusCode).toBe(400);
    const c = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/checklist/SECOP_ASF`, payload: { statut: 'DEROGATION', motif: 'ASF en cours' } })).json();
    expect(statut(c, 'SECOP_ASF')).toMatchObject({ statut: 'DEROGATION' });
    expect(statut(c, 'SECOP_ASF').message).toContain('Motif : ASF en cours');
    expect(c.derogations).toBe(1);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/checklist/FICHES_TECHNIQUES`, payload: { statut: 'DEROGATION', motif: 'test' } })).statusCode).toBe(400);
  });
});
