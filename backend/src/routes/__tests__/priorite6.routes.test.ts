// Partie 5, 6 et 10 · IFU modifiable, logo, experts (CV), page de garde et contenu du dossier complet (ZIP)
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-p6-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0;
let b = 0;
let marcheId = 0;
// PNG 1 × 1 valide
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const corps = (champ: string, nom: string, type: string, contenu: Buffer) => {
  const b2 = '----gmp6';
  return {
    payload: Buffer.concat([Buffer.from(`--${b2}\r\nContent-Disposition: form-data; name="${champ}"; filename="${nom}"\r\nContent-Type: ${type}\r\n\r\n`), contenu, Buffer.from(`\r\n--${b2}--\r\n`)]),
    headers: { 'content-type': `multipart/form-data; boundary=${b2}` },
  };
};
const en = (id: number) => ({ 'x-entreprise': String(id) });

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'A SARL', ifu: 'IFU-A', adresse: 'Ouaga' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B SARL', ifu: 'IFU-B' }).returning();
  a = ea.id; b = eb.id;
  await dbMod.db.insert(s.mercurialePrix).values({ codeArticle: '05.10', designation: 'Ordinateur', unite: 'U', epicentre: 'OUAGADOUGOU', anneeVersion: 2026, prixMinimum: '1', prixMoyen: '2', prixMaximum: '900000' });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['entreprise', 'entrepriseRoutes'], ['experts', 'expertsRoutes'], ['page-garde', 'pageGardeRoutes'], ['marches', 'marchesRoutes']] as const) {
    await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  }
  await app.ready();
  const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'AOO N°2026-200', autoriteContractante: 'Commune de Kaya', objetMarche: 'Fourniture de matériel',
    epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 100000 } })).json();
  marcheId = m.id;
  await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { codeArticle: '05.10', quantite: 1, prixUnitaireHT: 500000 } });
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('IFU modifiable', () => {
  it('accepte un nouvel IFU, refuse celui d’une autre entreprise (409)', async () => {
    const ok = await app.inject({ method: 'PUT', url: '/api/entreprise', payload: { ifu: 'ifu-a2' } });
    expect(ok.json().ifu).toBe('IFU-A2');
    const ko = await app.inject({ method: 'PUT', url: '/api/entreprise', payload: { ifu: 'IFU-B' } });
    expect(ko.statusCode).toBe(409);
    expect(ko.json().erreur).toBe('Cet IFU est déjà utilisé par une autre entreprise. Vérifiez le numéro saisi.');
    expect((await app.inject({ method: 'PUT', url: '/api/entreprise', payload: { ifu: ' ' } })).statusCode).toBe(400);
  });
});

describe('Logo', () => {
  it('PNG accepté, image non valide refusée, logo propre à chaque entreprise', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/entreprise/logo', ...corps('logo', 'faux.png', 'image/png', Buffer.from('pas une image')) })).statusCode).toBe(415);
    const r = await app.inject({ method: 'POST', url: '/api/entreprise/logo', ...corps('logo', 'logo.png', 'image/png', PNG) });
    expect(r.statusCode).toBe(200);
    expect(r.json().aUnLogo).toBe(true);
    expect(fs.existsSync(path.join(dossier, 'logos', `entreprise-${a}.png`))).toBe(true);
    expect((await app.inject({ method: 'GET', url: '/api/entreprise/logo' })).headers['content-type']).toBe('image/png');
    expect((await app.inject({ method: 'GET', url: '/api/entreprise/logo', headers: en(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/entreprise/logo', ...corps('logo', 'gros.png', 'image/png', Buffer.concat([PNG, Buffer.alloc(1024 * 1024)])) })).statusCode).toBe(413);
  });
  it('la lettre de soumission est générée avec le logo', async () => {
    await (await import('./aide-lettre-dao')).doterLettreDao();
    const pdf = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/lettre-soumission` });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.rawPayload.includes('/Subtype /Image')).toBe(true);
  });
});

describe('Experts (CV)', () => {
  let id = 0;
  it('création, modification, isolation et PDF du CV', async () => {
    const c = await app.inject({ method: 'POST', url: '/api/experts', payload: { nomComplet: 'Awa OUEDRAOGO', postePropose: 'Chef de mission', anneesExperience: 12,
      diplomes: [{ annee: '2008', diplome: 'Ingénieur génie civil', etablissement: '2iE' }, { annee: '', diplome: '', etablissement: '' }],
      experiences: [{ periode: '2015 à 2024', employeur: 'BTP SA', poste: 'Conducteur de travaux', missions: 'Suivi de chantiers' }], referencesTexte: 'M. KABORE' } });
    expect(c.statusCode).toBe(201);
    id = c.json().id;
    expect(c.json().diplomes).toHaveLength(1); // ligne vide retirée
    expect((await app.inject({ method: 'POST', url: '/api/experts', payload: { nomComplet: '' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: `/api/experts/${id}`, payload: { ...(c.json() as Record<string, unknown>), postePropose: 'Ingénieur principal' } })).json().postePropose).toBe('Ingénieur principal');
    expect((await app.inject({ method: 'GET', url: '/api/experts', headers: en(b) })).json()).toEqual([]);
    expect((await app.inject({ method: 'GET', url: `/api/experts/${id}/cv`, headers: en(b) })).statusCode).toBe(404);
    const cv = await app.inject({ method: 'GET', url: `/api/experts/${id}/cv` });
    expect(cv.headers['content-type']).toContain('application/pdf');
    expect(cv.headers['content-disposition']).toContain('CV_Awa_OUEDRAOGO.pdf');
    expect(cv.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('Page de garde et dossier complet', () => {
  it('valeurs par défaut, enregistrement, PDF par mention, isolation', async () => {
    const d = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/page-de-garde` })).json();
    expect(d).toMatchObject({ titre: "Réponse au Dossier d'Appel d'Offres AOO N°2026-200", sousTitre: 'Fourniture de matériel', avecLogo: true });
    const e = await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/page-de-garde`, payload: { titre: 'Réponse au Dossier de Demande de Prix', sousTitre: 'Lot unique', avecLogo: true } });
    expect(e.json().titre).toBe('Réponse au Dossier de Demande de Prix');
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/page-de-garde`, payload: { titre: '', sousTitre: '' } })).statusCode).toBe(400);
    const pdf = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/page-de-garde/pdf?mention=${encodeURIComponent('OFFRE FINANCIÈRE')}` });
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.headers['content-disposition']).toContain('page-de-garde-OFFRE_FINANCIERE.pdf');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/page-de-garde`, headers: en(b) })).statusCode).toBe(404);
  });
  it('ZIP : page de garde dans A, B et C, CV de l’expert dans B', async () => {
    const zip = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-complet` })).rawPayload;
    for (const env of ['Enveloppe_A_Administrative', 'Enveloppe_B_Technique', 'Enveloppe_C_Financiere']) expect(zip.includes(`${env}/00_page_de_garde.pdf`)).toBe(true);
    expect(zip.includes('Enveloppe_B_Technique/CV_01_Awa_OUEDRAOGO.pdf')).toBe(true);
    expect(zip.includes('Enveloppe_B_Technique/cv_experts.txt')).toBe(false);
  });
});
