// Lot 3 · Signature électronique simple : dépôt des images, apposition sur le dossier final
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-sig-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0; let b = 0; let marcheId = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const image = (nom: string) => fs.readFileSync(path.join(__dirname, 'fixtures', nom));
const envoi = (t: Buffer) => {
  const bnd = '----gmpsig';
  return { payload: Buffer.concat([Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="image"; filename="i.png"\r\nContent-Type: image/png\r\n\r\n`), t, Buffer.from(`\r\n--${bnd}--\r\n`)]),
    headers: { 'content-type': `multipart/form-data; boundary=${bnd}` } };
};

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-SG', adresse: 'Ouaga', telephone: '70', qualiteSignataire: 'La Gérante', signataireNom: 'SAWADOGO Awa' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-SG2' }).returning();
  a = ea.id; b = eb.id;
  await dbMod.db.insert(s.utilisateurs).values({ email: 'g@agridi-sig.bf', motDePasseHache: 'x', nom: 'SAWADOGO', role: 'ADMIN', entrepriseId: a });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['entreprise', 'entrepriseRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-060', autoriteContractante: 'Commune', objetMarche: 'Travaux',
    epicentreExecution: 'OUAGADOUGOU', montantCautionExige: 1000, utiliserMercuriale: false } })).json().id;
  await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { designation: 'Fouilles', quantite: 2, prixUnitaireHT: 1000 } });
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Signature électronique', () => {
  it('dépôt de la signature et du cachet, refus d’un format invalide, isolation', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/entreprise/signature/signature', ...envoi(image('signature.png')) })).statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/entreprise/signature/cachet', ...envoi(image('cachet.png')) })).json()).toEqual({ signature: true, cachet: true });
    expect((await app.inject({ method: 'POST', url: '/api/entreprise/signature/cachet', ...envoi(Buffer.from('pas une image')) })).statusCode).toBe(415);
    expect((await app.inject({ method: 'GET', url: '/api/entreprise/signature', headers: en(b) })).json()).toEqual({ signature: false, cachet: false });
  });
  it('le dossier final porte la mention de signature électronique', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-final.pdf?offre=FINANCIERE&exemplaire=ORIGINAL` });
    expect(r.statusCode).toBe(200);
    fs.writeFileSync(path.join(os.tmpdir(), 'gmp-dossier-signe.pdf'), r.rawPayload);
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(r.rawPayload);
    expect(doc.getPageCount()).toBeGreaterThan(3);
    // Les images (cachet, signature) sont intégrées au PDF
    expect(r.rawPayload.toString('latin1')).toMatch(/\/Subtype\s*\/Image/);
  });
});
