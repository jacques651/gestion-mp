// Priorités 3 à 10 (retours AGRIDI) · DQE modifiable, en-tête, marchés similaires, matériel, pièces des experts, ZIP
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-agridi2-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0;
let b = 0;
let marcheId = 0;
let ligneId = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAAAJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n%test\n');
/** Corps multipart : champs texte puis un fichier. */
const envoi = (nom: string, type: string, contenu: Buffer, champs: Record<string, string> = {}) => {
  const bnd = '----gmpagridi';
  const parties = Object.entries(champs).map(([k, v]) => Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  return {
    payload: Buffer.concat([...parties, Buffer.from(`--${bnd}\r\nContent-Disposition: form-data; name="fichier"; filename="${nom}"\r\nContent-Type: ${type}\r\n\r\n`), contenu, Buffer.from(`\r\n--${bnd}--\r\n`)]),
    headers: { 'content-type': `multipart/form-data; boundary=${bnd}` },
  };
};

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-AG', adresse: 'Kaya' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B SARL', ifu: 'IFU-B2' }).returning();
  a = ea.id; b = eb.id;
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['entreprise', 'entrepriseRoutes'], ['experts', 'expertsRoutes'], ['page-garde', 'pageGardeRoutes'], ['marches', 'marchesRoutes'], ['references', 'referencesRoutes']] as const) {
    await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  }
  await app.ready();
  const m = await app.inject({ method: 'POST', url: '/api/marches', payload: {
    numeroDao: 'DPX N°2026-003/RKLS/PSBT/CBSM/PRCP', autoriteContractante: 'Commune de Boussouma', objetMarche: 'Travaux de construction de salles de classes',
    epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 800000, utiliserMercuriale: false,
    lot: 'Lot 1 : Zanzi', sourceFinancement: 'FMD', materielExige: [{ designation: 'Camion ben d’une capacité de 8 m3 minimum', quantite: 1 }, { designation: 'vibreur', quantite: 1 }] } });
  marcheId = m.json().id;
  ligneId = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { designation: 'Fouilles', unite: 'm³', quantite: 10, prixUnitaireHT: 2500, numItem: 'I.4' } })).json().id;
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('P4 · En-tête personnalisé', () => {
  it('enregistre le texte d’en-tête et l’utilise dans la page de garde', async () => {
    const e = await app.inject({ method: 'PUT', url: '/api/entreprise', payload: { enteteTexte: 'Bâtiment · Travaux publics · Agrément B2' } });
    expect(e.json().enteteTexte).toBe('Bâtiment · Travaux publics · Agrément B2');
    expect((await app.inject({ method: 'PUT', url: '/api/entreprise', payload: { enteteTexte: 'x'.repeat(401) } })).statusCode).toBe(400);
    const pdf = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/page-de-garde/pdf` });
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('P7 · DQE modifiable', () => {
  it('modifie désignation, unité, quantité et prix ; refuse une quantité nulle ; isolation', async () => {
    const r = await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/lignes/${ligneId}`, payload: { designation: 'Fouilles en rigoles', unite: 'm3', quantite: 12.5, prixUnitaireHT: 3000 } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ designation: 'Fouilles en rigoles', unite: 'm3', quantite: 12.5, prixUnitaireHT: 3000, totalHT: 37500, numItem: 'I.4' });
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/lignes/${ligneId}`, payload: { quantite: 0 } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/lignes/999999`, payload: { quantite: 1 } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/lignes/${ligneId}`, headers: en(b), payload: { quantite: 1 } })).statusCode).toBe(404);
  });
});

describe('P8 · Marchés similaires', () => {
  it('CRUD et isolation entre entreprises', async () => {
    const c = await app.inject({ method: 'POST', url: '/api/marches-similaires', payload: { reference: 'DPX 2024-011', objet: 'Construction de 3 salles de classes', montant: 24500000, annee: 2024, client: 'Commune de Pissila' } });
    expect(c.statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/marches-similaires', payload: { reference: '' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/marches-similaires', headers: en(b) })).json()).toEqual([]);
    expect((await app.inject({ method: 'DELETE', url: `/api/marches-similaires/${c.json().id}`, headers: en(b) })).statusCode).toBe(404);
    const u = await app.inject({ method: 'PUT', url: `/api/marches-similaires/${c.json().id}`, payload: { ...(c.json() as object), montant: 25000000 } });
    expect(u.json().montant).toBe(25000000);
  });
});

describe('P10 · Matériel et justificatifs', () => {
  it('matériel, justificatif PDF accepté, format inconnu refusé, tableau rempli', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/materiels', payload: { designation: 'Camion benne 10 m3', quantite: 1, annee: 2019, etat: 'Bon', appartenance: 'PROPRE', immatriculation: '11 HJ 2233' } })).json();
    const j = await app.inject({ method: 'POST', url: `/api/materiels/${m.id}/justificatifs`, ...envoi('carte-grise.pdf', 'application/pdf', PDF, { type: 'CARTE_GRISE' }) });
    expect(j.statusCode).toBe(201);
    expect(j.json().justificatifs).toEqual([expect.objectContaining({ type: 'CARTE_GRISE', nomOrigine: 'carte-grise.pdf' })]);
    expect((await app.inject({ method: 'POST', url: `/api/materiels/${m.id}/justificatifs`, ...envoi('x.txt', 'text/plain', Buffer.from('texte'), { type: 'FACTURE' }) })).statusCode).toBe(422);
    expect((await app.inject({ method: 'POST', url: `/api/materiels/${m.id}/justificatifs`, ...envoi('x.pdf', 'application/pdf', PDF, { type: 'AUTRE' }) })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: `/api/materiels/${m.id}/justificatifs/CARTE_GRISE`, headers: en(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/materiels/${m.id}/justificatifs/CARTE_GRISE` })).rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    const t = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/materiel` })).json();
    expect(t.lignes.map((l: { materiel: { id: number } | null; manque: boolean }) => [l.materiel?.id ?? null, l.manque])).toEqual([[m.id, false], [null, true]]);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/materiel`, headers: en(b) })).statusCode).toBe(404);
  });
});

describe('P9 · Pièces des experts', () => {
  it('CV PDF uniquement, diplôme image, options du CV, alertes d’années', async () => {
    const e = (await app.inject({ method: 'POST', url: '/api/experts', payload: { nomComplet: 'Awa OUEDRAOGO', postePropose: 'Chef de chantier', dateNaissance: '1990-01-01', anneesExperience: 10,
      diplomes: [{ annee: '1998', diplome: 'BTS Génie civil', etablissement: 'ISGE' }], experiences: [{ periode: '2015-2020', employeur: 'SOGEA', poste: 'Conducteur', missions: 'Écoles' }], referencesTexte: '', inclureDiplome: true } })).json();
    expect(e.inclureDiplome).toBe(true);
    expect(e.alertes[0]).toContain('à 8 ans');
    expect((await app.inject({ method: 'POST', url: `/api/experts/${e.id}/fichiers/cv`, ...envoi('cv.png', 'image/png', PNG) })).statusCode).toBe(422);
    expect((await app.inject({ method: 'POST', url: `/api/experts/${e.id}/fichiers/cv`, ...envoi('cv.pdf', 'application/pdf', PDF) })).json().aUnCv).toBe(true);
    expect((await app.inject({ method: 'POST', url: `/api/experts/${e.id}/fichiers/diplome`, ...envoi('diplome.png', 'image/png', PNG) })).json().aUnDiplome).toBe(true);
    expect((await app.inject({ method: 'POST', url: `/api/experts/${e.id}/fichiers/diplome`, headers: { ...en(b), ...envoi('d.png', 'image/png', PNG).headers }, payload: envoi('d.png', 'image/png', PNG).payload })).statusCode).toBe(404);
    const cv = await app.inject({ method: 'GET', url: `/api/experts/${e.id}/cv` });
    expect(cv.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('ZIP · Enveloppe B complète et BPU en lettres', () => {
  it('marchés similaires, matériel, justificatifs, pièces des experts ; BPU avec prix en lettres', async () => {
    const zip = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-complet` })).rawPayload;
    for (const f of ['Enveloppe_B_Technique/marches_similaires.csv', 'Enveloppe_B_Technique/materiel_propose.csv', 'Enveloppe_B_Technique/CV_01_Awa_OUEDRAOGO.pdf',
      'Enveloppe_B_Technique/CV_01_Awa_OUEDRAOGO_cv_origine.pdf', 'Enveloppe_B_Technique/CV_01_Awa_OUEDRAOGO_diplome.png', 'carte_grise.pdf']) expect(zip.includes(f)).toBe(true);
    const { prixEnLettres } = await import('@backend/services/dossier.service');
    expect(prixEnLettres(3000)).toBe('Trois mille francs CFA');
  });
});

describe('Inscription simplifiée · lettre sans IFU', () => {
  it('refuse la lettre tant que l’IFU n’est pas saisi, l’accepte ensuite', async () => {
    await (await import('./aide-lettre-dao')).doterLettreDao();
    const dbMod = await import('@backend/db/index');
    const s = await import('@backend/db/schema');
    const { eq } = await import('drizzle-orm');
    await dbMod.db.update(s.entreprises).set({ ifu: null }).where(eq(s.entreprises.id, a));
    const { genererLettreSoumission } = await import('@backend/services/pdf.service');
    const ko = await genererLettreSoumission(marcheId, a, { utilisateurId: 1 } as never);
    expect(ko).toMatchObject({ ok: false, statut: 400 });
    expect((await app.inject({ method: 'PUT', url: '/api/entreprise', payload: { ifu: 'ifu-ag' } })).json().ifu).toBe('IFU-AG');
    expect((await genererLettreSoumission(marcheId, a, { utilisateurId: 1 } as never)).ok).toBe(true);
  });
});
