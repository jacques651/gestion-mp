// Lot 4 · Circuit de validation : équipe, 2 niveaux, personnes distinctes, renvoi commenté, dossier final bloqué
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-valid-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let ent = 0; let autre = 0; let monteur = 0; let chef = 0; let directeur = 0; let marcheId = 0;
const qui = (userId: number, entrepriseId = ent) => ({ 'x-user': String(userId), 'x-entreprise': String(entrepriseId) });

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [e] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-VA' }).returning();
  const [e2] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-VA2' }).returning();
  ent = e.id; autre = e2.id;
  [{ id: monteur }] = await dbMod.db.insert(s.utilisateurs).values({ email: 'monteur@agridi.bf', motDePasseHache: 'x', nom: 'Monteur', role: 'ADMIN', entrepriseId: ent }).returning();
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: Number(req.headers['x-user']), entrepriseId: Number(req.headers['x-entreprise']), role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['validation', 'validationRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', headers: qui(monteur), payload: { numeroDao: 'DPX N°2026-050', autoriteContractante: 'Commune', objetMarche: 'Travaux',
    epicentreExecution: 'OUAGADOUGOU', montantCautionExige: 1000, utiliserMercuriale: false } })).json().id;
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Équipe et circuit', () => {
  it('le gestionnaire ajoute ses collègues et règle 2 niveaux ; un collègue ne le peut pas', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/equipe', headers: qui(monteur), payload: { nom: 'Chef de service', email: 'chef@agridi.bf', motDePasse: 'Provisoire1' } });
    expect(r.statusCode).toBe(201);
    chef = r.json().find((m: { email: string }) => m.email === 'chef@agridi.bf').id;
    directeur = (await app.inject({ method: 'POST', url: '/api/equipe', headers: qui(monteur), payload: { nom: 'Directeur', email: 'dg@agridi.bf', motDePasse: 'Provisoire2' } })).json()
      .find((m: { email: string }) => m.email === 'dg@agridi.bf').id;
    expect((await app.inject({ method: 'POST', url: '/api/equipe', headers: qui(chef), payload: { nom: 'X', email: 'x@agridi.bf', motDePasse: 'Provisoire3' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'PUT', url: '/api/validation/circuit', headers: qui(monteur), payload: { niveaux: 2, validateurs: { 1: [chef] } } })).statusCode).toBe(400);
    const c = (await app.inject({ method: 'PUT', url: '/api/validation/circuit', headers: qui(monteur), payload: { niveaux: 2, validateurs: { 1: [chef], 2: [directeur] } } })).json();
    expect(c).toMatchObject({ niveaux: 2, validateurs: { 1: [chef], 2: [directeur] } });
  });
});

describe('Validation d’un dossier', () => {
  const dossierFinal = () => app.inject({ method: 'GET', url: `/api/marches/${marcheId}/dossier-final.pdf?offre=TECHNIQUE`, headers: qui(monteur) });
  it('dossier final bloqué avant validation ; soumission puis renvoi commenté', async () => {
    expect((await dossierFinal()).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/validation/soumettre`, headers: qui(monteur) })).json()).toMatchObject({ etat: 'EN_VALIDATION', niveau: 1 });
    // Le directeur (niveau 2) ne peut pas valider le niveau 1
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/validation/valider`, headers: qui(directeur) })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/validation/renvoyer`, headers: qui(chef), payload: { commentaire: '' } })).statusCode).toBe(400);
    const r = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/validation/renvoyer`, headers: qui(chef), payload: { commentaire: 'Caution expirée : à renouveler' } })).json();
    expect(r).toMatchObject({ etat: 'MONTAGE', niveau: 0 });
    expect(r.historique.at(-1)).toMatchObject({ decision: 'RENVOYE', nom: 'Chef de service', commentaire: 'Caution expirée : à renouveler' });
  });
  it('deux validations par deux personnes distinctes, puis dossier final autorisé', async () => {
    await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/validation/soumettre`, headers: qui(monteur) });
    expect((await app.inject({ method: 'GET', url: '/api/validation/a-valider', headers: qui(chef) })).json()).toHaveLength(1);
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/validation/valider`, headers: qui(chef) })).json()).toMatchObject({ etat: 'EN_VALIDATION', niveau: 2 });
    expect((await dossierFinal()).statusCode).toBe(409);
    const v = (await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/validation/valider`, headers: qui(directeur) })).json();
    expect(v).toMatchObject({ etat: 'VALIDE', niveau: 2 });
    expect(v.historique.map((h: { decision: string }) => h.decision)).toEqual(['SOUMIS', 'RENVOYE', 'SOUMIS', 'VALIDE', 'VALIDE']);
    expect((await dossierFinal()).statusCode).not.toBe(409);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/validation`, headers: qui(monteur, autre) })).statusCode).toBe(404);
  });
});
