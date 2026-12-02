// Partie 5 — La lettre libre est supprimée : la route répond 410 et renvoie vers la lettre au modèle du DAO
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { lettresRoutes } from '@backend/routes/lettres.routes';

describe('POST /api/lettres/generer', () => {
  const app = Fastify();
  beforeAll(async () => { await app.register(lettresRoutes); await app.ready(); });
  afterAll(() => app.close());
  it('410 : plus de lettre hors du modèle du DAO', async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/lettres/generer', payload: { entrepriseNom: 'X' } });
    expect(rep.statusCode).toBe(410);
    expect(rep.json().erreur).toContain('modèle du DAO');
  });
});
