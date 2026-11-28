// Étape 1 · Routes de la checklist : NÉANT, non exigée, pièce jointe, complétude, isolation, ZIP
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-checklist-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0;
let b = 0;
let marcheId = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const PDF = Buffer.from('%PDF-1.4\n%test\n');
const envoi = (contenu: Buffer, champs: Record<string, string> = {}) => {
  const bnd = '----gmpck';
  const parties = Object.entries(champs).map(([k, v]) => Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  return { payload: Buffer.concat([...parties, Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="fichier"; filename="caution.pdf"\r\nContent-Type: application/pdf\r\n\r\n`), contenu, Buffer.from(`\r\n--${bnd}--\r\n`)]),
    headers: { 'content-type': `multipart/form-data; boundary=${bnd}` } };
};
const piece = (c: { elements: { code: string; statut: string }[] }, code: string) => c.elements.find((x) => x.code === code)!;

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-CK' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-CK2' }).returning();
  a = ea.id; b = eb.id;
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['checklist', 'checklistRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-004', autoriteContractante: 'Mairie de Kongoussi', objetMarche: 'Travaux',
    epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 500000, utiliserMercuriale: false } })).json().id;
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Checklist du dossier', () => {
  it('marché neuf : incomplet, manques signalés ; isolation entre entreprises', async () => {
    const c = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist` })).json();
    expect(c.complet).toBe(false);
    expect(piece(c, 'DQE').statut).toBe('A_COMPLETER');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist`, headers: en(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/dossiers/completude', headers: en(b) })).json()).toEqual([]);
  });

  it('NÉANT, non exigée, refus de NÉANT sur une pièce à joindre, annulation', async () => {
    const avant = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist` })).json().pourcentage;
    const n = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/checklist/LITIGES`, payload: { statut: 'NEANT' } })).json();
    expect(piece(n, 'LITIGES').statut).toBe('NEANT');
    expect(n.pourcentage).toBeGreaterThan(avant);
    expect(piece((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/checklist/PLANS`, payload: { statut: 'NON_EXIGEE' } })).json(), 'PLANS').statut).toBe('NON_EXIGEE');
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/checklist/GARANTIE`, payload: { statut: 'NEANT' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/checklist/INCONNUE`, payload: { statut: 'NEANT' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/checklist/LITIGES`, headers: en(b), payload: { statut: 'NEANT' } })).statusCode).toBe(404);
    expect(piece((await app.inject({ method: 'DELETE', url: `/api/marches/${marcheId}/checklist/PLANS` })).json(), 'PLANS').statut).toBe('A_COMPLETER');
  });

  it('pièce jointe : caution valable puis expirée avant la date limite ; fichier relu', async () => {
    const ok = await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/checklist/GARANTIE/fichier`, ...envoi(PDF, { dateExpiration: '2099-01-01' }) });
    expect(ok.statusCode).toBe(201);
    expect(piece(ok.json(), 'GARANTIE')).toMatchObject({ statut: 'OK', nomOrigine: 'caution.pdf' });
    const ko = await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/checklist/GARANTIE/fichier`, ...envoi(PDF, { dateExpiration: '2020-01-01' }) });
    expect(piece(ko.json(), 'GARANTIE').statut).toBe('EXPIREE');
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/checklist/GARANTIE/fichier`, ...envoi(Buffer.from('texte')) })).statusCode).toBe(422);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist/GARANTIE/fichier` })).rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/checklist/GARANTIE/fichier`, headers: en(b) })).statusCode).toBe(404);
    const comp = (await app.inject({ method: 'GET', url: '/api/dossiers/completude' })).json();
    expect(comp).toEqual([expect.objectContaining({ marcheId, complet: false })]);
  });

  it('ZIP : pièce jointe rangée et liste A_COMPLETER.txt', async () => {
    await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { designation: 'Fouilles', quantite: 2, prixUnitaireHT: 1000 } });
    const zip = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-complet` })).rawPayload;
    expect(zip.includes('Enveloppe_A_Administrative/Pieces_jointes/garantie.pdf')).toBe(true);
    expect(zip.includes('A_COMPLETER.txt')).toBe(true);
  });
});
