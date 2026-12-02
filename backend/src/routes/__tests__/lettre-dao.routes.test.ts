// Lettre conforme au DAO : modèle collé, champs pré-remplis puis saisis, PDF, isolation
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-ldao-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
let a = 0; let b = 0; let marcheId = 0;
const en = (id: number) => ({ 'x-entreprise': String(id) });
const modele = fs.readFileSync(path.join(__dirname, '../../../../shared/domain/utils/__tests__/modele-lettre-dpx.txt'), 'utf8');

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [ea] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-LD', signataireNom: 'SAWADOGO Awa', qualiteSignataire: 'La Gérante' }).returning();
  const [eb] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'B', ifu: 'IFU-LD2' }).returning();
  a = ea.id; b = eb.id;
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? a), role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['lettre-dao', 'lettreDaoRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
  marcheId = (await app.inject({ method: 'POST', url: '/api/marches', payload: { numeroDao: 'DPX N°2026-003', autoriteContractante: 'Commune de Boussouma', objetMarche: 'Travaux de construction',
    epicentreExecution: 'OUAGADOUGOU', montantCautionExige: 1000, utiliserMercuriale: false, modeleLettre: modele } })).json().id;
  await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { designation: 'Fouilles', quantite: 2, prixUnitaireHT: 500000 } });
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Lettre conforme au DAO', () => {
  it('modèle repris à la création, champs pré-remplis, saisie enregistrée, PDF généré', async () => {
    const l = (await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/lettre-dao` })).json();
    expect(l.modele.startsWith('Lettre de soumission de l’offre')).toBe(true);
    const champ = (x: { champs: { champ: string; valeur: string }[] }, t: string) => x.champs.find((c) => c.champ.includes(t))!;
    expect(champ(l, 'Autorité contractante').valeur).toBe('Commune de Boussouma');
    expect(champ(l, 'prix total').valeur).toContain('(1 180 000)'); // montant TTC du devis
    const valeurs = Object.fromEntries(l.champs.map((c: { champ: string; valeur: string }) => [c.champ, c.valeur]));
    valeurs[champ(l, 'additifs').champ] = 'N°1 du 15/11/2026';
    const r = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/lettre-dao`, payload: { valeurs, exclus: [] } })).json();
    expect(champ(r, 'additifs').valeur).toBe('N°1 du 15/11/2026');
    expect(r.paragraphes.every((p: { exclu: boolean }) => !p.exclu)).toBe(true);
    const pdf = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/lettre-dao.pdf` });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });
  it('sans modèle : extraction impossible sans DAO conservé ; modèle retiré : aucune lettre (jamais une lettre libre ni un modèle d’un autre DAO) ; isolation', async () => {
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lettre-dao/extraire` })).statusCode).toBe(422);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/lettre-dao`, headers: en(b) })).statusCode).toBe(404);
    const r = (await app.inject({ method: 'PUT', url: `/api/marches/${marcheId}/lettre-dao/modele`, payload: { modele: null } })).json();
    expect(r.modele).toBeNull();
    expect((await app.inject({ method: 'GET', url: `/api/marches/${marcheId}/lettre-dao.pdf` })).statusCode).toBe(404);
  });
});
