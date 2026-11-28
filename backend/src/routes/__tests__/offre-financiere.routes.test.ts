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
