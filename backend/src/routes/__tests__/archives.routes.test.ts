// Archives · DAO d'origine conservé, enregistrement des dossiers montés en versions, téléchargement, isolation
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import JSZip from 'jszip';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-archives-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0;
let b = 0;
let marcheId = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const docxMinimal = async () => { const z = new JSZip(); z.file('word/document.xml', '<w:document xmlns:w="w"><w:body><w:p><w:r><w:t>Demande de prix N° 2026-003</w:t></w:r></w:p></w:body></w:document>'); return z.generateAsync({ type: 'nodebuffer' }); };
const envoi = (nom: string, contenu: Buffer) => {
  const bnd = '----gmparch';
  return { payload: Buffer.concat([Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="fichier"; filename="${nom}"\r\nContent-Type: application/octet-stream\r\n\r\n`), contenu, Buffer.from(`\r\n--${bnd}--\r\n`)]),
    headers: { 'content-type': `multipart/form-data; boundary=${bnd}` } };
};

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-AR', adresse: 'Ouaga', telephone: '76', qualiteSignataire: 'Gérante', signataireNom: 'SAWADOGO' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-AR2' }).returning();
  a = ea.id; b = eb.id;
  await dbMod.db.insert(s.utilisateurs).values({ email: 'g@ar.bf', motDePasseHache: 'x', nom: 'SAWADOGO', role: 'ADMIN', entrepriseId: a });
  await dbMod.db.insert(s.mercurialePrix).values({ codeArticle: '01.01', designation: 'Ciment', unite: 'T', epicentre: 'OUAGADOUGOU', anneeVersion: 2026, prixMinimum: '90000', prixMoyen: '95000', prixMaximum: '100000' });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['dao-import', 'daoImportRoutes'], ['marches', 'marchesRoutes'], ['archives', 'archivesRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Archives des dossiers montés', () => {
  it('DAO analysé conservé puis rattaché au marché créé', async () => {
    const r = (await app.inject({ method: 'POST', url: '/api/dao/analyser', ...envoi('DAO AGRIDI.docx', await docxMinimal()) })).json();
    expect(r.fichierDao).toMatch(/^dao-.+\.docx$/);
    expect(r.nomFichierDao).toBe('DAO AGRIDI.docx');
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-003', autoriteContractante: 'Commune de Boussouma', objetMarche: 'Travaux',
      epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 800000, fichierDao: r.fichierDao, nomFichierDao: r.nomFichierDao } })).json();
    marcheId = m.id;
    expect(m.daoNomOrigine).toBe('DAO AGRIDI.docx');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dao` })).rawPayload.subarray(0, 2).toString()).toBe('PK');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dao`, headers: en(b) })).statusCode).toBe(404);
    // Fichier d'une autre entreprise ou inventé : jamais rattaché
    const autre = (await app.inject({ method: 'POST', url: '/api/marches', headers: en(b), payload: { numeroDao: 'X', autoriteContractante: 'Y', objetMarche: 'Z', epicentreExecution: 'OUAGADOUGOU',
      dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 1, fichierDao: r.fichierDao } })).json();
    expect(autre.daoNomOrigine).toBeNull();
  });

  it('enregistrement : version 1 puis 2, contenu complet du ZIP, liste, isolation, suppression', async () => {
    await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { codeArticle: '01.01', quantite: 2, prixUnitaireHT: 95000 } });
    const v1 = await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/archives`, payload: { libelle: 'Avant dépôt' } });
    expect(v1.statusCode).toBe(201);
    expect(v1.json()).toMatchObject({ version: 1, libelle: 'Avant dépôt', numeroDao: 'DPX N°2026-003' });
    expect(v1.json().totalTTC).toBeGreaterThan(0);
    const v2 = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/archives`, payload: {} })).json();
    expect(v2.version).toBe(2);
    const zip = await JSZip.loadAsync((await app.inject({ method: 'GET', url: `/api/archives/${v1.json().id}/fichier` })).rawPayload);
    const noms = Object.keys(zip.files);
    for (const n of ['01_DAO/DAO_AGRIDI.docx', '04_Mercuriale/mercuriale_OUAGADOUGOU_2026.csv', '04_Mercuriale/lignes_et_controle_mercuriale.csv', '06_Donnees/marche.json', 'LISEZ_MOI.txt']) expect(noms).toContain(n);
    expect(noms.filter((n) => n.startsWith('02_Dossier_final/'))).toHaveLength(4);
    expect(noms.some((n) => n.startsWith('03_Dossier_complet/'))).toBe(true);
    expect(JSON.parse(await zip.file('06_Donnees/marche.json')!.async('string')).lignes).toHaveLength(1);
    expect((await app.inject({ method: 'GET', url: '/api/archives' })).json().map((x: { version: number }) => x.version).sort()).toEqual([1, 2]);
    expect((await app.inject({ method: 'GET', url: '/api/archives', headers: en(b) })).json()).toEqual([]);
    expect((await app.inject({ method: 'GET', url: `/api/archives/${v2.id}/fichier`, headers: en(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/archives`, headers: en(b), payload: {} })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/archives/${v2.id}` })).statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/archives` })).json()).toHaveLength(1);
  });

  it('DAO joint après coup (PDF), format refusé', async () => {
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/dao`, ...envoi('dao.pdf', Buffer.from('%PDF-1.4\n%x\n')) })).json().daoNomOrigine).toBe('dao.pdf');
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/dao`, ...envoi('dao.txt', Buffer.from('texte')) })).statusCode).toBe(422);
  });
});
