// Étape 4 · Dossier final assemblé : garde ORIGINAL/COPIE, sommaire, intercalaires, pièces jointes, pages « PIÈCE À JOINDRE »
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { PDFDocument } from 'pdf-lib';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-final-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0;
let b = 0;
let marcheId = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const pages = async (b: Buffer) => (await PDFDocument.load(b)).getPageCount();

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-FIN', adresse: '02 BP 5997', telephone: '76', qualiteSignataire: 'La Gérante', signataireNom: 'SAWADOGO' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-FIN2' }).returning();
  a = ea.id; b = eb.id;
  await dbMod.db.insert(s.utilisateurs).values({ email: 'g@agridi.bf', motDePasseHache: 'x', nom: 'SAWADOGO', role: 'ADMIN', entrepriseId: a });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  await app.register((await import('@backend/routes/marches.routes')).marchesRoutes);
  await app.ready();
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-003/RKLS', autoriteContractante: 'Commune de Boussouma', objetMarche: 'Travaux de construction',
    lot: 'Lot 1 : Zanzi', epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 800000, utiliserMercuriale: false } })).json().id;
  await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { designation: 'Fouilles', quantite: 2, prixUnitaireHT: 1000, chapitre: 'I-TERRASSEMENT' } });
  // Pièces de la checklist : garantie jointe (image), plans non exigés
  const { enregistrerFichier } = await import('@backend/services/fichiers.service');
  const f = enregistrerFichier(a, 'piece', PNG) as { nom: string };
  await dbMod.db.insert(s.piecesDossier).values([{ marcheId, code: 'GARANTIE', statut: 'JOINTE', fichier: f.nom, nomOrigine: 'caution.png' }, { marcheId, code: 'PLANS', statut: 'NON_EXIGEE' }]);
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Dossier final assemblé', () => {
  it('offre technique ORIGINAL : PDF unique, pièces manquantes comptées, plans non exigés absents', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-final.pdf?offre=TECHNIQUE&exemplaire=ORIGINAL` });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-disposition']).toContain('Offre_technique_ORIGINAL_DPX');
    expect(Number(r.headers['x-pieces-manquantes'])).toBeGreaterThan(5);
    expect(await pages(r.rawPayload)).toBeGreaterThan(20);
    const { assemblerDossier } = await import('@backend/services/assemblage.service');
    const t = await assemblerDossier(marcheId, a, 'TECHNIQUE', 'COPIE', { utilisateurId: 1 });
    expect(t.ok && t.manques).toEqual(expect.arrayContaining(['Attestation de situation fiscale (ASF)', 'Reçu d’achat du dossier (quittance du Trésor)']));
    expect(t.ok && t.manques).not.toContain('Plans');
    expect(t.ok && t.manques).not.toContain('Garantie de soumission (caution ou déclaration signée)');
  });
  it('offre financière COPIE : garde, sommaire, lettre, DQE et BPU avec intercalaires ; aucune pièce manquante', async () => {
    await (await import('./aide-lettre-dao')).doterLettreDao();
    const r = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-final.pdf?offre=financiere&exemplaire=copie` });
    expect(r.statusCode).toBe(200);
    expect(r.headers['x-pieces-manquantes']).toBe('0');
    expect(await pages(r.rawPayload)).toBeGreaterThanOrEqual(8);
  });
  it('DPX : ordre officiel des deux offres', async () => {
    const { assemblerDossier } = await import('@backend/services/assemblage.service');
    const t = await assemblerDossier(marcheId, a, 'TECHNIQUE', 'ORIGINAL', { utilisateurId: 1 });
    const s = t.ok ? t.sections : [];
    const ordre = ['REÇU D’ACHAT', 'GARANTIE DE SOUMISSION', 'CERTIFICAT DE VISITE', 'LETTRE D’ENGAGEMENT', 'RENSEIGNEMENTS SUR LA SOCIÉTÉ', 'QUALIFICATION', 'DÉCLARATION DE GARANTIE',
      'MARCHÉS RÉSILIÉS', 'LITIGES', 'PLAN DE CHARGE', 'PROVENANCE', 'PIÈCES ADMINISTRATIVES', 'PIÈCES TECHNIQUES', 'PLANNING', 'PERSONNEL AFFECTÉ', 'MATÉRIEL AFFECTÉ', 'MÉTHODOLOGIE']
      .map((x) => s.findIndex((y) => y.includes(x)));
    expect(ordre.every((i) => i >= 0)).toBe(true);
    expect([...ordre].sort((x, y) => x - y)).toEqual(ordre);
    expect(s.find((x) => x.startsWith('PLANNING'))).toContain('(lot 1)');
    const f = await assemblerDossier(marcheId, a, 'FINANCIERE', 'ORIGINAL', { utilisateurId: 1 });
    expect((f.ok ? f.sections : []).slice(0, 3).map((x) => x.split(' (')[0])).toEqual(['LETTRE DE SOUMISSION', 'BORDEREAU DES PRIX UNITAIRES', 'DEVIS QUANTITATIF ET ESTIMATIF']);
  });
  it('mode emplacements : pages « INSÉRER ICI », aucune pièce comptée manquante pour les documents externes', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-final.pdf?offre=TECHNIQUE&exemplaire=ORIGINAL&emplacements=1` });
    expect(r.statusCode).toBe(200);
    const { assemblerDossier } = await import('@backend/services/assemblage.service');
    const t = await assemblerDossier(marcheId, a, 'TECHNIQUE', 'ORIGINAL', { utilisateurId: 1 }, { emplacements: true });
    expect(t.ok && t.manques.filter((m) => /Reçu|ASF|Garantie de soumission|visite/i.test(m))).toEqual([]);
  });
  it('paramètres invalides, marché d’une autre entreprise', async () => {
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-final.pdf?offre=AUTRE` })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-final.pdf?exemplaire=BROUILLON` })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-final.pdf`, headers: en(b) })).statusCode).toBe(404);
  });
  it('ZIP : dossier final ORIGINAL des deux offres', async () => {
    const zip = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-complet` })).rawPayload;
    expect(zip.includes('Dossier_final/Offre_technique_ORIGINAL_')).toBe(true);
    expect(zip.includes('Dossier_final/Offre_financiere_ORIGINAL_')).toBe(true);
  });
});

describe('Documents générés', () => {
  it('méthodologie, planning, engagement, procuration en PDF ; code inconnu ; délai modifiable', async () => {
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/parametres`, payload: { delaiExecutionJours: 90 } })).json().delaiExecutionJours).toBe(90);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/parametres`, payload: { delaiExecutionJours: 0 } })).statusCode).toBe(400);
    for (const c of ['methodologie', 'PLANNING', 'ENGAGEMENT_DEONTOLOGIE', 'PROCURATION']) {
      const r = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/documents/${c}.pdf` });
      expect(r.statusCode).toBe(200);
      expect(r.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    }
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/documents/AUTRE.pdf` })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/documents/PLANNING.pdf`, headers: en(b) })).statusCode).toBe(404);
    // Dossier final : documents générés insérés, plus de page « PIÈCE À JOINDRE » pour eux ; procuration absente sans mandataire
    const { assemblerDossier } = await import('@backend/services/assemblage.service');
    const t = await assemblerDossier(marcheId, a, 'TECHNIQUE', 'ORIGINAL', { utilisateurId: 1 });
    expect(t.ok && t.manques.filter((m) => /Méthodologie|Planning|déontologie|Procuration/i.test(m))).toEqual([]);
  });
});
