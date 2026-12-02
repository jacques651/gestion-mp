// Conformité au DAO : CV au modèle du DAO (champs entre crochets), ordre des pièces appliqué au dossier final
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { PDFDocument } from 'pdf-lib';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-conf-'));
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
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-CF', adresse: '02 BP 5997', telephone: '76', qualiteSignataire: 'La Gérante', signataireNom: 'SAWADOGO' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-CF2' }).returning();
  a = ea.id; b = eb.id;
  await dbMod.db.insert(s.utilisateurs).values({ email: 'g@agridi.bf', motDePasseHache: 'x', nom: 'SAWADOGO', role: 'ADMIN', entrepriseId: a });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  await app.register((await import('@backend/routes/marches.routes')).marchesRoutes);
  await app.register((await import('@backend/routes/modeles-dao.routes')).modelesDaoRoutes);
  await app.register((await import('@backend/routes/experts.routes')).expertsRoutes);
  await app.register((await import('@backend/routes/entreprise.routes')).entrepriseRoutes);
  await app.register((await import('@backend/routes/references.routes')).referencesRoutes);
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

const MODELE = `Curriculum vitae du personnel proposé
Poste proposé : [Insérer le poste]
Nom : [Insérer le nom complet]
Formation : [Indiquer les diplômes]
[Signature de l'expert]`;

describe('Conformité au DAO', () => {
  it('CV au modèle du DAO : champs pré-remplis, saisie conservée, PDF ; isolation', async () => {
    const x = (await app.inject({ method: 'POST', url: '/api/experts', payload: { nomComplet: 'OUEDRAOGO Paul', postePropose: 'Conducteur des travaux', anneesExperience: 10, diplomes: [{ annee: '2008', diplome: 'Ingénieur GC', etablissement: '2iE' }] } })).json();
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/cv-dao/${x.id}/pdf` })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/conformite-dao/modele-cv`, payload: { modele: MODELE } })).json().cv).toBe(true);
    const cv = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/cv-dao/${x.id}` })).json();
    expect(cv.champs.map((c: { champ: string }) => c.champ)).toEqual(['Insérer le poste', 'Insérer le nom complet', 'Indiquer les diplômes', "Signature de l'expert"]);
    expect(cv.champs[0].valeur).toBe('Conducteur des travaux');
    const maj = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/cv-dao/${x.id}`, payload: { valeurs: { 'Insérer le nom complet': 'Paul OUEDRAOGO' } } })).json();
    expect(maj.champs[1].valeur).toBe('Paul OUEDRAOGO');
    const pdf = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/cv-dao/${x.id}/pdf` });
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/cv-dao/${x.id}`, headers: en(b) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/conformite-dao/lire` })).statusCode).toBe(422);
  });
  it('ordre des pièces ajusté : appliqué au dossier final', async () => {
    const r = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/conformite-dao/ordre`, payload: { technique: ['PLANNING', 'RECU_ACHAT', 'x-invalide'], financiere: ['BPU', 'DQE', 'LETTRE_SOUMISSION'] } })).json();
    expect(r.ordre.technique).toEqual(['PLANNING', 'RECU_ACHAT']);
    const { assemblerDossier } = await import('@backend/services/assemblage.service');
    const f = await assemblerDossier(marcheId, a, 'FINANCIERE', 'ORIGINAL', { utilisateurId: 1 });
    expect((f.ok ? f.sections : []).slice(0, 3).map((s) => s.split(' (')[0])).toEqual(['BORDEREAU DES PRIX UNITAIRES', 'DEVIS QUANTITATIF ET ESTIMATIF', 'LETTRE DE SOUMISSION']);
    const t = await assemblerDossier(marcheId, a, 'TECHNIQUE', 'ORIGINAL', { utilisateurId: 1 });
    const s = t.ok ? t.sections : [];
    expect(s.findIndex((x) => x.startsWith('PLANNING'))).toBeLessThan(s.findIndex((x) => x.startsWith('REÇU')));
  });
  it('dossier modèle : textes types modifiables, ESSS et organisation, attestations du personnel et mise à disposition', async () => {
    const tt = (await app.inject({ method: 'GET', url: '/api/entreprise/textes-types' })).json();
    expect(tt.ESSS).toContain('Politique environnementale');
    expect((await app.inject({ method: 'PUT', url: '/api/entreprise/textes-types', payload: { ORGANISATION: '# 1. ÉQUIPE\nTexte de AGRIDI pour {OBJET}' } })).json().ORGANISATION).toContain('Texte de AGRIDI');
    expect((await app.inject({ method: 'GET', url: '/api/entreprise/textes-types', headers: en(b) })).json().ORGANISATION).not.toContain('AGRIDI');
    expect((await app.inject({ method: 'PUT', url: '/api/entreprise/textes-types', payload: {} })).statusCode).toBe(400);
    const mat = await app.inject({ method: 'POST', url: '/api/materiels', payload: { designation: 'Camion citerne', quantite: 1, etat: 'Bon', appartenance: 'MISE_A_DISPOSITION', immatriculation: '11 MH 1176', marque: 'Renault', proprietaireNom: 'OUEDRAOGO Boukary' } });
    expect(mat.json()).toMatchObject({ marque: 'Renault', proprietaireNom: 'OUEDRAOGO Boukary' });
    await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/conformite-dao/ordre`, payload: { technique: [], financiere: [] } });
    const { assemblerDossier } = await import('@backend/services/assemblage.service');
    const t = await assemblerDossier(marcheId, a, 'TECHNIQUE', 'ORIGINAL', { utilisateurId: 1 });
    const s = t.ok ? t.sections : [];
    expect(s).toEqual(expect.arrayContaining(['ORGANISATION DES TRAVAUX SUR LE SITE', 'MÉTHODOLOGIE ENVIRONNEMENT-SANTÉ-SÉCURITÉ SOCIALE (ESSS)']));
    const pdf = t.ok ? t.pdf.toString('latin1') : '';
    expect(pdf.length).toBeGreaterThan(1000);
  });
  it('profil du DAO : validation, postes et matériel exigés remplis, mention sur la page de garde, colonnes du DAO', async () => {
    const fs2 = await import('node:fs');
    const { extraireProfilDao } = await import('@domain/utils/profil-dao');
    const profil = extraireProfilDao(fs2.readFileSync(new URL('../../../../shared/domain/utils/__tests__/fixtures/dao-dpx-extraits.txt', import.meta.url), 'utf8'));
    const dbMod = await import('@backend/db/index');
    const s = await import('@backend/db/schema');
    const { eq } = await import('drizzle-orm');
    await dbMod.db.update(s.marches).set({ profilDao: JSON.stringify(profil) }).where(eq(s.marches.id, marcheId));
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/conformite-dao` })).json().profil.copies.valeur).toBe(2);
    const r = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/conformite-dao/profil`, payload: { copies: 3, valide: true } })).json();
    expect(r.profil).toMatchObject({ valide: true, copies: { valeur: 3 } });
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/conformite-dao/profil`, payload: { valide: true }, headers: en(b) })).statusCode).toBe(404);
    const { listerPostes } = await import('@backend/services/controles-technique.service');
    expect((await listerPostes(marcheId, a)).map((x) => x.poste)).toContain('Chef de chantier BTP');
    const { tableauMaterielMarche } = await import('@backend/services/references.service');
    expect((await tableauMaterielMarche(marcheId, a))!.exige.length).toBe(6);
    const { genererFormulairesPdf } = await import('@backend/services/formulaires.service');
    expect((await genererFormulairesPdf(marcheId, a, ['PLAN_CHARGE']))!.subarray(0, 5).toString()).toBe('%PDF-');
  });
  it('formulaires du DAO : champs entre crochets listés, saisis et repris à l’impression ; isolation', async () => {
    const l = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/formulaires-dao` })).json();
    expect(l.map((f: { code: string }) => f.code).sort()).toEqual(['DECLARATION_GARANTIE', 'ENGAGEMENT_DEONTOLOGIE', 'RENSEIGNEMENTS']);
    const eli = l.find((f: { code: string }) => f.code === 'RENSEIGNEMENTS');
    expect(eli.champs.find((c: { champ: string }) => c.champ === 'Insérer le nom du Soumissionnaire').valeur).toBe('AGRIDI SARL');
    const r = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/formulaires-dao/RENSEIGNEMENTS`, payload: { valeurs: { 'Insérer l’âge du promoteur': '45 ans' } } })).json();
    expect(r.find((f: { code: string }) => f.code === 'RENSEIGNEMENTS').apercu.join('\n')).toContain('Age : 45 ans');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/formulaires-dao`, headers: en(b) })).statusCode).toBe(404);
  });
});
