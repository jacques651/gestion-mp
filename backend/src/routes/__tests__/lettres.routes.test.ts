// Partie 5 — Test d'intégration de la route /api/lettres/generer (Fastify inject, sans réseau ni base)
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { lettresRoutes } from '@backend/routes/lettres.routes';

const exemple = {
  entrepriseNom: 'BURKINA TECH SARL', entrepriseIfu: '00012345A', entrepriseAdresse: 'Ouagadougou, Burkina Faso',
  entrepriseTelephone: '+226 25 00 00 00', autoriteContractante: 'Ministère de la Santé', numeroDao: 'AOO N°2026-042',
  objetMarche: 'Fourniture de matériel informatique', montantHT: 2_500_000, regime: 'RNI', estFinancementExterieur: false,
  montantCaution: 500_000, banqueCaution: 'Coris Bank', validiteJours: 90, dateDepot: '2026-11-13', lieu: 'Ouagadougou',
  signataireNom: 'K. KORGO', signataireQualite: 'Directeur Général',
};

describe('POST /api/lettres/generer', () => {
  const app = Fastify();
  beforeAll(async () => { await app.register(lettresRoutes); await app.ready(); });
  afterAll(() => app.close());

  it('renvoie un PDF (200, application/pdf)', async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/lettres/generer', payload: exemple });
    expect(rep.statusCode).toBe(200);
    expect(rep.headers['content-type']).toContain('application/pdf');
    expect(rep.headers['content-disposition']).toContain('lettre-soumission.pdf');
    expect(rep.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('refuse une requête incomplète (400)', async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/lettres/generer', payload: { entrepriseNom: 'X' } });
    expect(rep.statusCode).toBe(400);
  });
});
