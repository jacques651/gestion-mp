// Partie 22 — Tests d'intégration : inscription, connexion, routes protégées et isolation des données
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-auth-'));
process.env.DATA_DIR = dossier;

let app: FastifyInstance;
let viderTentatives: () => void;
let client: { close(): Promise<void> };
const futur = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 16);

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const { authRoutes } = await import('@backend/routes/auth.routes');
  const { secopRoutes } = await import('@backend/routes/secop.routes');
  const { marchesRoutes } = await import('@backend/routes/marches.routes');
  const { authentifier } = await import('@backend/middlewares/auth.middleware');
  viderTentatives = (await import('@backend/services/tentatives.service')).viderTentatives;
  client = dbMod.client;
  await dbMod.initDB();
  // Même organisation que server.ts
  app = Fastify();
  await app.register(authRoutes);
  await app.register(async (p) => {
    p.addHook('preHandler', authentifier);
    await p.register(secopRoutes);
    await p.register(marchesRoutes);
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await client?.close();
  fs.rmSync(dossier, { recursive: true, force: true });
});

const compte = (n: string) => ({
  nom: `Utilisateur ${n}`, email: `${n}@exemple.bf`, motDePasse: 'MotDePasse123', entrepriseNom: `ENTREPRISE ${n}`,
});
const connexion = async (n: string) =>
  (await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: `${n}@exemple.bf`, motDePasse: 'MotDePasse123' } })).json().token as string;
const auth = (token: string) => ({ authorization: `Bearer ${token}` });

describe('/api/auth', () => {
  it('register : crée le compte et son entreprise (premier compte = ADMIN)', async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/auth/register', payload: compte('a') });
    expect(rep.statusCode).toBe(201);
    expect(rep.json()).toMatchObject({ email: 'a@exemple.bf', role: 'ADMIN', entrepriseNom: 'ENTREPRISE a' });
    expect(rep.json()).not.toHaveProperty('motDePasseHache');

    // IFU fourni (facultatif) : enregistré en majuscules
    const b = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { ...compte('b'), entrepriseIfu: 'ifub' } });
    expect(b.json().role).toBe('SOUMISSIONNAIRE');
  });

  it('register sans IFU : entreprise créée avec ifu = null, plusieurs fois sans conflit UNIQUE', async () => {
    const { db } = await import('@backend/db/index');
    const { entreprises } = await import('@backend/db/schema');
    const { eq } = await import('drizzle-orm');
    for (const n of ['s1', 's2']) {
      const rep = await app.inject({ method: 'POST', url: '/api/auth/register', payload: compte(n) });
      expect(rep.statusCode).toBe(201);
      const [e] = await db.select().from(entreprises).where(eq(entreprises.id, rep.json().entrepriseId));
      expect(e.ifu).toBeNull();
    }
    // IFU vide : traité comme absent
    const vide = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { ...compte('s3'), entrepriseIfu: '  ' } });
    expect(vide.statusCode).toBe(201);
  });

  it("register : refuse un IFU déjà rattaché à un compte", async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { ...compte('z'), entrepriseIfu: 'IFUB' } });
    expect(rep.statusCode).toBe(409);
  });

  it('register : refuse un email déjà utilisé et un mot de passe trop court', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/auth/register', payload: compte('a') })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/auth/register', payload: { ...compte('c'), motDePasse: '123' } })).statusCode).toBe(400);
  });

  it('login : jeton valide, puis /me', async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'A@exemple.bf', motDePasse: 'MotDePasse123' } });
    expect(rep.statusCode).toBe(200);
    const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth(rep.json().token) });
    expect(me.json()).toMatchObject({ email: 'a@exemple.bf', entrepriseNom: 'ENTREPRISE a' });
  });

  it('login : mauvais mot de passe → 401', async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'a@exemple.bf', motDePasse: 'faux' } });
    expect(rep.statusCode).toBe(401);
  });
});

describe('/api/auth/mot-de-passe (Partie 26)', () => {
  it('refuse un mot de passe actuel faux, accepte puis permet la connexion avec le nouveau', async () => {
    const t = await connexion('b');
    const faux = await app.inject({ method: 'PUT', url: '/api/auth/mot-de-passe', headers: auth(t), payload: { actuel: 'xxx', nouveau: 'Nouveau12345' } });
    expect(faux.statusCode).toBe(400);
    const ok = await app.inject({ method: 'PUT', url: '/api/auth/mot-de-passe', headers: auth(t), payload: { actuel: 'MotDePasse123', nouveau: 'Nouveau12345' } });
    expect(ok.statusCode).toBe(200);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'b@exemple.bf', motDePasse: 'Nouveau12345' } });
    expect(login.statusCode).toBe(200);
    // Remise de l'ancien mot de passe pour les tests suivants
    await app.inject({ method: 'PUT', url: '/api/auth/mot-de-passe', headers: auth(login.json().token), payload: { actuel: 'Nouveau12345', nouveau: 'MotDePasse123' } });
  });
});

describe('Sécurité — anti-bruteforce', () => {
  // Chaque scénario part d'un compteur vide (les tests précédents ont pu enregistrer des échecs)
  beforeEach(() => viderTentatives());
  afterAll(() => viderTentatives());
  const essai = (motDePasse: string) => app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'a@exemple.bf', motDePasse } });

  it("un succès remet le compteur à zéro", async () => {
    for (let i = 0; i < 4; i++) expect((await essai('faux')).statusCode).toBe(401);
    expect((await essai('MotDePasse123')).statusCode).toBe(200);
    for (let i = 0; i < 4; i++) expect((await essai('faux')).statusCode).toBe(401);
    expect((await essai('MotDePasse123')).statusCode).toBe(200);
  });

  it('5 échecs consécutifs : 429 pendant 15 minutes, même avec le bon mot de passe', async () => {
    for (let i = 0; i < 4; i++) expect((await essai('faux')).statusCode).toBe(401);
    const cinquieme = await essai('faux');
    expect(cinquieme.statusCode).toBe(429);
    expect(cinquieme.json().erreur).toBe('Trop de tentatives. Réessayez dans 15 minutes.');
    expect(cinquieme.headers['retry-after']).toBe('900');
    expect((await essai('MotDePasse123')).statusCode).toBe(429);
    // Les autres comptes ne sont pas touchés
    const b = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'b@exemple.bf', motDePasse: 'MotDePasse123' } });
    expect(b.statusCode).toBe(200);
  });
});

describe('Sécurité — mot de passe par défaut', () => {
  it('connexion : mustChangePassword, API bloquée (403) jusqu’au changement, puis accès avec le nouveau jeton', async () => {
    const { db } = await import('@backend/db/index');
    const { utilisateurs } = await import('@backend/db/schema');
    const { hasherMotDePasse } = await import('@backend/services/securite.service');
    const { eq } = await import('drizzle-orm');
    await db.update(utilisateurs).set({ motDePasseHache: await hasherMotDePasse('Admin123!'), doitChangerMotDePasse: true })
      .where(eq(utilisateurs.email, 'b@exemple.bf'));

    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'b@exemple.bf', motDePasse: 'Admin123!' } });
    expect(login.json().mustChangePassword).toBe(true);
    const t = login.json().token;
    expect((await app.inject({ method: 'GET', url: '/api/marches', headers: auth(t) })).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/api/auth/me', headers: auth(t) })).statusCode).toBe(200);

    const chg = await app.inject({ method: 'PUT', url: '/api/auth/mot-de-passe', headers: auth(t), payload: { actuel: 'Admin123!', nouveau: 'MotDePasse123' } });
    expect(chg.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/marches', headers: auth(chg.json().token) })).statusCode).toBe(200);
    const relogin = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'b@exemple.bf', motDePasse: 'MotDePasse123' } });
    expect(relogin.json().mustChangePassword).toBe(false);
  });
});

describe('routes protégées', () => {
  it('401 sans jeton ou avec un jeton invalide', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/marches' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/entreprises', headers: auth('faux') })).statusCode).toBe(401);
  });

  it("isolation : l'entreprise B ne voit ni les marchés ni les pièces de A", async () => {
    const [ta, tb] = [await connexion('a'), await connexion('b')];
    const [ea] = (await app.inject({ method: 'GET', url: '/api/entreprises', headers: auth(ta) })).json();
    const entreprisesB = (await app.inject({ method: 'GET', url: '/api/entreprises', headers: auth(tb) })).json();
    expect(entreprisesB).toHaveLength(1);
    expect(entreprisesB[0].id).not.toBe(ea.id);

    // A crée un marché (même en essayant de l'attribuer à B, il reste rattaché à A)
    const m = await app.inject({ method: 'POST', url: '/api/marches', headers: auth(ta), payload: {
      entrepriseId: entreprisesB[0].id, numeroDao: 'AOO-A', autoriteContractante: 'X', objetMarche: 'Y',
      epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot: futur, montantCautionExige: 100000 } });
    expect(m.statusCode).toBe(201);
    expect(m.json().entrepriseId).toBe(ea.id);

    expect((await app.inject({ method: 'GET', url: '/api/marches', headers: auth(ta) })).json()).toHaveLength(1);
    expect((await app.inject({ method: 'GET', url: '/api/marches', headers: auth(tb) })).json()).toHaveLength(0);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${m.json().id}`, headers: auth(tb) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${m.json().id}/verifier-dossier`, headers: auth(tb) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/entreprises/${ea.id}/pieces`, headers: auth(tb) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/entreprises/${ea.id}/pieces`, headers: auth(ta) })).statusCode).toBe(200);
  });
});

describe('Inscription simplifiée (IFU facultatif)', () => {
  it('validation : aucun IFU exigé ; formulaire sans champ IFU', async () => {
    const { validerInscription } = await import('@backend/services/auth.service');
    expect(validerInscription({ nom: 'A', email: 'a@b.bf', motDePasse: '12345678', entrepriseNom: 'X' })).toEqual([]);
    const fs2 = await import('node:fs');
    const source = fs2.readFileSync(new URL('../../../../frontend/src/features/auth/RegisterPage.tsx', import.meta.url), 'utf8');
    expect(source).not.toContain("'entrepriseIfu'");
    const page = fs2.readFileSync(new URL('../../../../frontend/src/features/parametres/FicheEntreprisePage.tsx', import.meta.url), 'utf8');
    expect(page).toContain('Saisissez votre IFU ici. Il est obligatoire pour générer la lettre de soumission.');
  });
});
