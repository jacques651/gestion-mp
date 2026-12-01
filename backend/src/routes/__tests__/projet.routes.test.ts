// Projet · type de procédure enregistré, checklist adaptée, documents générés, AMI sans offre financière
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-projet-'));
process.env.DATA_DIR = dossier;
let app: FastifyInstance;
let client: { close(): Promise<void> };
const base = { numeroDao: 'DPX N°2026-010', autoriteContractante: 'Commune de Kaya', objetMarche: 'Fourniture de vivres', epicentreExecution: 'OUAGADOUGOU', montantCautionExige: 100000, utiliserMercuriale: false };

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const s = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [e] = await dbMod.db.insert(s.entreprises).values({ raisonSociale: 'AGRIDI SARL', ifu: 'IFU-PJ', adresse: 'Ouagadougou', telephone: '70', qualiteSignataire: 'Gérante', signataireNom: 'S' }).returning();
  await dbMod.db.insert(s.utilisateurs).values({ email: 'p@agridi.bf', motDePasseHache: 'x', nom: 'S', role: 'ADMIN', entrepriseId: e.id });
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: e.id, role: 'ADMIN' }; });
  for (const [mod, nom] of [['marches', 'marchesRoutes'], ['checklist', 'checklistRoutes']] as const) await app.register((await import(`@backend/routes/${mod}.routes`))[nom]);
  await app.ready();
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

const code = (c: { elements: { code: string; statut: string }[] }, x: string) => c.elements.find((e) => e.code === x)!.statut;

describe('Projet · type de procédure', () => {
  it('fournitures en DPX : pièces propres aux fournitures exigées, documents générés', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { ...base, typeProcedure: 'DPX', natureMarche: 'FOURNITURES', delaiExecutionJours: 30 } })).json();
    expect(m).toMatchObject({ typeProcedure: 'DPX', natureMarche: 'FOURNITURES', procedureAutre: null });
    await app.inject({ method: 'POST', url: `/api/marches/${m.id}/lignes`, payload: { designation: 'Riz', quantite: 10, prixUnitaireHT: 20000, unite: 'Sac' } });
    const c = (await app.inject({ method: 'GET', url: `/api/marches/${m.id}/checklist` })).json();
    expect([code(c, 'METHODOLOGIE'), code(c, 'FICHES_TECHNIQUES'), code(c, 'PROFORMA'), code(c, 'ACCORD_GROUPEMENT')]).toEqual(['NON_EXIGEE', 'A_COMPLETER', 'OK', 'NON_EXIGEE']);
    for (const doc of ['PRESENTATION', 'DETERMINATION_PRIX', 'PROFORMA', 'LISTE_FOURNITURES']) {
      const r = await app.inject({ method: 'GET', url: `/api/marches/${m.id}/documents/${doc}.pdf` });
      expect(r.statusCode, doc).toBe(200);
      expect(r.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    }
  });
  it('AMI : offre financière non exigée ; procédure « Autre » nommée ; valeur inconnue refusée', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { ...base, objetMarche: 'Étude de faisabilité', typeProcedure: 'AMI' } })).json();
    const c = (await app.inject({ method: 'GET', url: `/api/marches/${m.id}/checklist` })).json();
    expect([code(c, 'DQE'), code(c, 'BPU'), code(c, 'GARANTIE')]).toEqual(['NON_EXIGEE', 'NON_EXIGEE', 'NON_EXIGEE']);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${m.id}/dossier-final.pdf?offre=FINANCIERE&exemplaire=ORIGINAL` })).statusCode).toBe(400);
    const p = await app.inject({ method: 'PUT', url: `/api/marches/${m.id}/parametres`, payload: { typeProcedure: 'AUTRE', procedureAutre: 'Entente directe' } });
    expect(p.json()).toMatchObject({ typeProcedure: 'AUTRE', procedureAutre: 'Entente directe' });
    expect((await app.inject({ method: 'POST', url: '/api/marches', payload: { ...base, typeProcedure: 'XYZ' } })).statusCode).toBe(400);
  });
});

describe('Projet · statut', () => {
  it('enregistre le statut du projet et refuse un statut inconnu', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: base })).json();
    expect(m.statutSoumission).toBe('BROUILLON');
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${m.id}/parametres`, payload: { statutSoumission: 'ATTRIBUE' } })).json().statutSoumission).toBe('ATTRIBUE');
    expect((await app.inject({ method: 'PUT', url: `/api/marches/${m.id}/parametres`, payload: { statutSoumission: 'GAGNE' } })).statusCode).toBe(400);
  });
});

describe('Références par domaine et fiche entreprise', () => {
  it('classe automatiquement une référence, garde un domaine choisi, enregistre les nouveaux champs de la fiche', async () => {
    const r2 = Fastify();
    r2.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: 1, role: 'ADMIN' }; });
    await r2.register((await import('@backend/routes/references.routes')).referencesRoutes);
    await r2.register((await import('@backend/routes/entreprise.routes')).entrepriseRoutes);
    await r2.ready();
    const base = { reference: 'DPX 2024-01', client: 'Commune', montant: 1000000, annee: 2024 };
    expect((await r2.inject({ method: 'POST', url: '/api/marches-similaires', payload: { ...base, objet: 'Fourniture d’un groupe électrogène 60 KVA' } })).json().domaine).toBe('GROUPES_ELECTROGENES');
    expect((await r2.inject({ method: 'POST', url: '/api/marches-similaires', payload: { ...base, objet: 'Travaux divers', domaine: 'BATIMENT' } })).json().domaine).toBe('BATIMENT');
    const e = await r2.inject({ method: 'PUT', url: '/api/entreprise', payload: { formeJuridique: 'SARL', numeroCnss: '123456', domainesActivite: 'Énergie solaire, Bâtiment et génie civil' } });
    expect(e.json()).toMatchObject({ formeJuridique: 'SARL', numeroCnss: '123456', domainesActivite: 'Énergie solaire, Bâtiment et génie civil' });
    await r2.close();
  });
});
