// Étape 2 · DQE et BPU (PDF), lettre « Demande de prix », lignes avec chapitres
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-offre-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0;
let marcheId = 0;

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-OF', adresse: '02 BP 5997 Ouagadougou 02', telephone: '76 49 40 40', qualiteSignataire: 'La Gérante' }).returning();
  a = ea.id;
  await dbMod.db.insert(s.utilisateurs).values({ email: 'g@agridi.bf', motDePasseHache: 'x', nom: 'SAWADOGO Tongnoma Sonia Karelle', role: 'ADMIN', entrepriseId: a });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: a, role: 'ADMIN' }; });
  await app.register((await import('@backend/routes/marches.routes')).marchesRoutes);
  await app.ready();
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-004/RKLS/PBAM/CKGS/PRCP', autoriteContractante: 'Mairie de Kongoussi',
    objetMarche: 'Travaux de construction d’un bâtiment administratif', lot: 'Lot 1', epicentreExecution: 'OUAGADOUGOU',
    dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 500000, utiliserMercuriale: false } })).json().id;
  for (const [numItem, designation, quantite, prix, chapitre, sousChapitre] of [
    ['0.1', 'Installation de chantier', 1, 150000, '0 · Travaux préparatoires', undefined],
    ['7.1.1', 'Gaines et fileries', 1, 400000, 'VII · Électricité', '7.1 · Réseau électrique'],
    ['7.2.1', 'Luminaire LED', 7, 20000, 'VII · Électricité', '7.2 · Appareillages'],
  ] as const) {
    await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { numItem, designation, quantite, prixUnitaireHT: prix, unite: 'U', chapitre, sousChapitre } });
  }
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Offre financière au format réel', () => {
  it('lignes : chapitre et sous-chapitre conservés', async () => {
    const lignes = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}` })).json().lignes;
    expect(lignes.map((l: { chapitre: string; sousChapitre: string | null }) => [l.chapitre, l.sousChapitre])).toEqual([
      ['0 · Travaux préparatoires', null], ['VII · Électricité', '7.1 · Réseau électrique'], ['VII · Électricité', '7.2 · Appareillages']]);
  });
  it('DQE et BPU : PDF générés ; marché sans ligne refusé', async () => {
    for (const t of ['dqe', 'bpu']) {
      const r = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/${t}.pdf` });
      expect(r.statusCode).toBe(200);
      expect(r.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    }
    const vide = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'AOO N°2026-1', autoriteContractante: 'X', objetMarche: 'Y', epicentreExecution: 'OUAGADOUGOU',
      dateLimiteDepot: `${new Date().getFullYear() + 1}-01-15T09:00`, montantCautionExige: 1 } })).json().id;
    expect((await app.inject({ method: 'GET', url: `/api/marches/${vide}/dqe.pdf` })).statusCode).toBe(400);
  });
  it('tableau du DQE : titres, sous-totaux de sous-chapitre et de chapitre ; BPU sans prix sur les chapitres', async () => {
    const { lignesTableauDqe } = await import('@backend/services/offre-financiere.service');
    const { structurerDqe } = await import('@domain/rules/dqe.rules');
    const lignes = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}` })).json().lignes;
    const dqe = lignesTableauDqe(structurerDqe(lignes), true).map((r) => `${r.style}:${r.cellules[1]}:${r.cellules[5] ?? ''}`);
    expect(dqe).toEqual(['chapitre:Travaux préparatoires:', 'ligne:Installation de chantier:150 000', 'sousTotal:Sous-total 0:150 000',
      'chapitre:Électricité:', 'sousChapitre:Réseau électrique:', 'ligne:Gaines et fileries:400 000', 'sousTotal:Sous-total 7.1:400 000',
      'sousChapitre:Appareillages:', 'ligne:Luminaire LED:140 000', 'sousTotal:Sous-total 7.2:140 000', 'sousTotal:Sous-total VII:540 000']);
    const bpu = lignesTableauDqe(structurerDqe(lignes), false);
    expect(bpu.filter((r) => r.style !== 'ligne').every((r) => r.cellules.slice(2).every((c) => c === ''))).toBe(true);
    expect(bpu.find((r) => r.style === 'ligne')!.cellules[4]).toBe('cent cinquante mille');
  });
  it('lettre : modèle « Demande de prix » automatique pour un DPX, total identique au DQE ; ZIP avec DQE et BPU en PDF', async () => {
    await (await import('./aide-lettre-dao')).doterLettreDao();
    const l = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/lettre-soumission` });
    expect(l.statusCode).toBe(200);
    const { genererLettreSoumission } = await import('@backend/services/pdf.service');
    const { genererDqePdf } = await import('@backend/services/offre-financiere.service');
    const r = await genererLettreSoumission(marcheId, a, { utilisateurId: 1 });
    const d = await genererDqePdf(marcheId, a);
    expect(r.ok && d.ok && r.totalTTC === d.totalTTC && d.ecarts.length === 0).toBe(true);
    const zip = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-complet` })).rawPayload;
    for (const f of ['Enveloppe_C_Financiere/devis_quantitatif_estimatif.pdf', 'Enveloppe_C_Financiere/bordereau_prix_unitaires.pdf']) expect(zip.includes(f)).toBe(true);
  });
});

describe('Étape 3 · Formulaires sur papier en-tête', () => {
  it('tous les formulaires ou un seul ; code inconnu refusé ; renseignements enregistrés ; ZIP', async () => {
    const tous = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/formulaires.pdf?date=2026-09-05` });
    expect(tous.statusCode).toBe(200);
    expect(tous.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/formulaires.pdf?code=litiges` })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/formulaires.pdf?code=AUTRE` })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/marches/999999/formulaires.pdf' })).statusCode).toBe(404);
    const { majEntreprise, validerMiseAJour } = await import('@backend/services/entreprise.service');
    const e = await majEntreprise(a, { anneeEnregistrement: 2010, signataireNom: 'SAWADOGO Tongnoma Sonia Karelle', comptesBancaires: 'ECOBANK : 170258855002' });
    expect(e).toMatchObject({ anneeEnregistrement: 2010, signataireNom: 'SAWADOGO Tongnoma Sonia Karelle', comptesBancaires: 'ECOBANK : 170258855002' });
    expect(validerMiseAJour({ anneeEnregistrement: 3000 })).toContain('année d’enregistrement invalide');
    const zip = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-complet` })).rawPayload;
    expect(zip.includes('Enveloppe_B_Technique/formulaires_entreprise.pdf')).toBe(true);
  });
});

describe('Étape 3 · CV au modèle du DAO', () => {
  it('la colonne « Maître d’ouvrage » est enregistrée et le CV est généré', async () => {
    const { creerExpert, genererCvPdf } = await import('@backend/services/experts.service');
    const x = await creerExpert(a, { nomComplet: 'DIALLA Abzéta', postePropose: 'Chef de chantier', dateNaissance: '1996-09-07', nationalite: null, telephone: null, email: null, anneesExperience: 9, langues: null,
      diplomes: [], experiences: [{ periode: '2025-À nos jours', employeur: 'AGRIDI SARL', poste: 'Chef de chantier', missions: 'Réhabilitation de la prison de Nouna', maitreOuvrage: 'MJDHRI' }], referencesTexte: '' });
    expect(x.experiences[0].maitreOuvrage).toBe('MJDHRI');
    expect((await genererCvPdf(x, 'AGRIDI SARL')).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
