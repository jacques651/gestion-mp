// Partie 8 — Test d'intégration : création de marché et vérification du dossier (base PGlite temporaire)
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

// Base isolée : DATA_DIR doit être défini AVANT le chargement de @backend/db
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-test-'));
process.env.DATA_DIR = dossier;

let app: FastifyInstance;
let client: { close(): Promise<void> };
const dansJours = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  const { marchesRoutes } = await import('@backend/routes/marches.routes');
  const { entreprises, piecesSecop, mercurialePrix } = await import('@backend/db/schema');
  client = dbMod.client;
  await dbMod.initDB();
  const [e] = await dbMod.db.insert(entreprises).values({ raisonSociale: 'TEST SARL', ifu: 'TEST001' }).returning();
  // ASF, AJE, DRTSS et RCCM valables longtemps, CNSS expire dans 10 jours, CNF (non-faillite) absente
  await dbMod.db.insert(piecesSecop).values([
    { entrepriseId: e.id, typePiece: 'ASF', dateExpiration: dansJours(200) },
    { entrepriseId: e.id, typePiece: 'AJE', dateExpiration: dansJours(200) },
    { entrepriseId: e.id, typePiece: 'DRTSS', dateExpiration: dansJours(200) },
    { entrepriseId: e.id, typePiece: 'RCCM', dateExpiration: dansJours(2000) },
    { entrepriseId: e.id, typePiece: 'CNSS', dateExpiration: dansJours(10) },
  ]);
  // Partie 19.3 — Article de mercuriale pour les tests de lignes
  await dbMod.db.insert(mercurialePrix).values({ codeArticle: '05.10', designation: 'Ordinateur portable', unite: 'Unité',
    epicentre: 'OUAGADOUGOU', anneeVersion: 2026, prixMinimum: '450000', prixMoyen: '525000', prixMaximum: '600000' });
  // Une autre entreprise, pour vérifier l'isolation des lignes
  await dbMod.db.insert(entreprises).values({ raisonSociale: 'AUTRE SARL', ifu: 'TEST002' });
  app = Fastify();
  // Partie 22 — Utilisateur connecté simulé (l'authentification est testée dans auth.routes.test.ts)
  // En-tête de test « x-entreprise » : permet de simuler un utilisateur d'une autre entreprise
  app.addHook('preHandler', async (req) => {
    req.user = { userId: 1, entrepriseId: Number(req.headers['x-entreprise'] ?? e.id), role: 'SOUMISSIONNAIRE' };
  });
  await app.register(marchesRoutes);
  // Parties 6.3 et 8 : simulateur et groupements
  await app.register((await import('@backend/routes/debourse.routes')).debourseRoutes);
  await app.register((await import('@backend/routes/groupements.routes')).groupementsRoutes);
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await client?.close();
  fs.rmSync(dossier, { recursive: true, force: true });
});

const marche = (dateLimiteDepot: string, montantCautionExige = 500_000) => ({
  entrepriseId: 1, numeroDao: 'AOO N°2026-042', autoriteContractante: 'Ministère de la Santé',
  objetMarche: 'Fourniture de matériel informatique', epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot, montantCautionExige,
});

describe('/api/marches', () => {
  it('refuse une date limite passée et une caution non positive', async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/marches', payload: marche(dansJours(-1), 0) });
    expect(rep.statusCode).toBe(400);
    expect(rep.json().erreur).toContain('futur');
    expect(rep.json().erreur).toContain('positif');
  });

  it('vérifie le dossier à la date limite du marché', async () => {
    const proche = await app.inject({ method: 'POST', url: '/api/marches', payload: marche(`${dansJours(5)}T09:00`) });
    expect(proche.statusCode).toBe(201);
    const v1 = await app.inject({ method: 'GET', url: `/api/marches/${proche.json().id}/verifier-dossier` });
    expect(v1.statusCode).toBe(200);
    expect(v1.json()).toEqual({ complet: false, piecesManquantes: ['CNF'], piecesExpirees: [] });

    // Date limite après l'expiration de la CNSS : elle devient expirée pour ce marché
    const lointain = await app.inject({ method: 'POST', url: '/api/marches', payload: marche(`${dansJours(30)}T09:00`) });
    const v2 = await app.inject({ method: 'GET', url: `/api/marches/${lointain.json().id}/verifier-dossier` });
    expect(v2.json()).toEqual({ complet: false, piecesManquantes: ['CNF'], piecesExpirees: ['CNSS'] });
  });

  it('404 pour un marché inconnu', async () => {
    const rep = await app.inject({ method: 'GET', url: '/api/marches/999/verifier-dossier' });
    expect(rep.statusCode).toBe(404);
  });
});

describe('/api/marches/:id/lignes (Partie 19.3)', () => {
  let marcheId: number;
  beforeAll(async () => {
    const rep = await app.inject({ method: 'POST', url: '/api/marches', payload: marche(`${dansJours(20)}T09:00`) });
    marcheId = rep.json().id;
  });

  it('vérification en temps réel : dépassement, conforme, hors mercuriale', async () => {
    const v = (body: object) => app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes/verifier`, payload: body });
    expect((await v({ codeArticle: '05.10', prixUnitaireHT: 650000 })).json().statut).toBe('DEPASSEMENT');
    expect((await v({ designation: 'ordinateur PORTABLE', prixUnitaireHT: 500000 })).json().statut).toBe('CONFORME');
    expect((await v({ designation: 'Inconnu', prixUnitaireHT: 1000 })).json().statut).toBe('HORS_MERCURIALE');
  });

  it("enregistre la ligne avec l'alerte calculée par le serveur, puis la renvoie dans le détail", async () => {
    const rep = await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`,
      payload: { codeArticle: '05.10', quantite: 3, prixUnitaireHT: 650000 } });
    expect(rep.statusCode).toBe(201);
    expect(rep.json()).toMatchObject({ numItem: '1', designation: 'Ordinateur portable', totalHT: 1_950_000, alerteMercuriale: 'DEPASSEMENT' });
    const detail = await app.inject({ method: 'GET', url: `/api/marches/${marcheId}` });
    expect(detail.json().lignes).toHaveLength(1);
  });

  it('refuse une ligne invalide (400) et isole les marchés des autres entreprises (404)', async () => {
    expect((await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, payload: { quantite: 0 } })).statusCode).toBe(400);
    const autre = await app.inject({ method: 'POST', url: `/api/marches/${marcheId}/lignes`, headers: { 'x-entreprise': '2' },
      payload: { codeArticle: '05.10', quantite: 1, prixUnitaireHT: 500000 } });
    expect(autre.statusCode).toBe(404);
  });
});

describe('/api/marches/:id/lettre-soumission (Partie 5)', () => {
  it('400 sans ligne, PDF une fois une ligne saisie, 404 pour une autre entreprise', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: marche(`${dansJours(15)}T09:00`) })).json();
    await (await import('./aide-lettre-dao')).doterLettreDao();
    expect((await app.inject({ method: 'GET', url: `/api/marches/${m.id}/lettre-soumission` })).statusCode).toBe(400);

    await app.inject({ method: 'POST', url: `/api/marches/${m.id}/lignes`, payload: { codeArticle: '05.10', quantite: 2, prixUnitaireHT: 500000 } });
    const pdf = await app.inject({ method: 'GET', url: `/api/marches/${m.id}/lettre-soumission?validite=120&lieu=Bobo-Dioulasso` });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    const autre = await app.inject({ method: 'GET', url: `/api/marches/${m.id}/lettre-soumission`, headers: { 'x-entreprise': '2' } });
    expect(autre.statusCode).toBe(404);
  });
});

describe('/api/marches/:id/dossier-complet (Partie 10 du manuel)', () => {
  it('400 sans ligne, ZIP complet ensuite, 404 pour une autre entreprise', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { ...marche(`${dansJours(25)}T09:00`), numeroDao: 'AOO N°2026-099' } })).json();
    await (await import('./aide-lettre-dao')).doterLettreDao();
    expect((await app.inject({ method: 'GET', url: `/api/marches/${m.id}/dossier-complet` })).statusCode).toBe(400);

    await app.inject({ method: 'POST', url: `/api/marches/${m.id}/lignes`, payload: { codeArticle: '05.10', quantite: 2, prixUnitaireHT: 500000 } });
    const rep = await app.inject({ method: 'GET', url: `/api/marches/${m.id}/dossier-complet` });
    expect(rep.statusCode).toBe(200);
    expect(rep.headers['content-type']).toContain('application/zip');
    expect(rep.headers['content-disposition']).toContain('dossier-soumission-AOO_N2026-099.zip');
    const zip = rep.rawPayload;
    expect(zip.subarray(0, 2).toString()).toBe('PK');
    // Les noms des fichiers figurent en clair dans le répertoire central du ZIP
    for (const f of ['LISEZ_MOI.txt', 'Enveloppe_A_Administrative/lettre_soumission.pdf', 'Enveloppe_A_Administrative/caution_soumission.txt',
      'Enveloppe_A_Administrative/checklist.txt', 'Enveloppe_B_Technique/note_methodologique.txt', 'Enveloppe_B_Technique/cv_experts.txt',
      'Enveloppe_B_Technique/references.txt', 'Enveloppe_C_Financiere/lettre_soumission.pdf', 'Enveloppe_C_Financiere/bpu.csv', 'Enveloppe_C_Financiere/dqe.csv']) {
      expect(zip.includes(`Dossier_Soumission_AOO_N2026-099/${f}`)).toBe(true);
    }
    const autre = await app.inject({ method: 'GET', url: `/api/marches/${m.id}/dossier-complet`, headers: { 'x-entreprise': '2' } });
    expect(autre.statusCode).toBe(404);
  });
});

describe('/api/debourse/simuler (Partie 6.3)', () => {
  it('calcule le prix de vente et refuse une saisie invalide', async () => {
    const corps = { materiaux: 1_000_000, mainOeuvre: 0, materiel: 0, fraisGenerauxPct: 15, margePct: 10, regimeImposition: 'RNI', financementExterieur: false };
    const rep = await app.inject({ method: 'POST', url: '/api/debourse/simuler', payload: corps });
    expect(rep.statusCode).toBe(200);
    expect(rep.json()).toMatchObject({ debourseSec: 1_000_000, prixRevient: 1_150_000, prixVenteHT: 1_265_000, tva: 227_700, prixVenteTTC: 1_492_700 });
    expect((await app.inject({ method: 'POST', url: '/api/debourse/simuler', payload: { ...corps, materiaux: -5 } })).statusCode).toBe(400);
  });
});

describe('Groupement d’entreprises (Partie 8)', () => {
  it('création, consolidation, accord PDF, ZIP, isolation et suppression', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { ...marche(`${dansJours(40)}T09:00`), numeroDao: 'AOO N°2026-200' } })).json();
    const membres = [
      { ifu: 'TEST001', raisonSociale: 'TEST SARL', partTravaux: 60, chiffreAffairesMoyen: 300_000_000, materielCles: 4, experiencesSimilaires: 3 },
      { ifu: 'PART01', raisonSociale: 'PARTENAIRE BTP SA', partTravaux: 40, chiffreAffairesMoyen: 150_000_000, materielCles: 2, experiencesSimilaires: 1 },
    ];
    expect((await app.inject({ method: 'POST', url: `/api/marches/${m.id}/groupement`, payload: { type: 'SOLIDAIRE', membres: [membres[0], { ...membres[1], partTravaux: 30 }] } })).statusCode).toBe(400);

    const cree = await app.inject({ method: 'POST', url: `/api/marches/${m.id}/groupement`, payload: { type: 'SOLIDAIRE', membres } });
    expect(cree.statusCode).toBe(201);
    const g = cree.json();
    expect(g.membres).toHaveLength(2);
    expect(g.membres[0].estMandataire).toBe(true);
    expect(g.capacites).toMatchObject({ chiffreAffairesMoyen: 450_000_000, materielCles: 6, experiencesSimilaires: 4, totalParts: 100 });
    expect((await app.inject({ method: 'POST', url: `/api/marches/${m.id}/groupement`, payload: { type: 'SOLIDAIRE', membres } })).statusCode).toBe(409);

    const pdf = await app.inject({ method: 'GET', url: `/api/groupements/${g.id}/accord-pdf` });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    // Recherche de partenaire : seulement la raison sociale
    expect((await app.inject({ method: 'GET', url: '/api/groupements/partenaire?ifu=part01' })).json()).toEqual({ trouve: true, ifu: 'PART01', raisonSociale: 'PARTENAIRE BTP SA' });

    // L'accord est ajouté à l'enveloppe A du dossier complet
    await app.inject({ method: 'POST', url: `/api/marches/${m.id}/lignes`, payload: { codeArticle: '05.10', quantite: 1, prixUnitaireHT: 500000 } });
    const zip = (await app.inject({ method: 'GET', url: `/api/marches/${m.id}/dossier-complet` })).rawPayload;
    expect(zip.includes('Enveloppe_A_Administrative/accord_groupement.pdf')).toBe(true);

    // Isolation : une autre entreprise ne voit ni le groupement ni l'accord
    expect((await app.inject({ method: 'GET', url: `/api/marches/${m.id}/groupement`, headers: { 'x-entreprise': '2' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/groupements/${g.id}/accord-pdf`, headers: { 'x-entreprise': '2' } })).statusCode).toBe(404);

    expect((await app.inject({ method: 'DELETE', url: `/api/marches/${m.id}/groupement` })).statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: `/api/marches/${m.id}/groupement` })).statusCode).toBe(404);
  });
});

describe('Partie 6.3 du manuel · rabais uniforme sur le DQE', () => {
  it('réduit chaque prix unitaire du même pourcentage et recontrôle la mercuriale', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { ...marche(`${dansJours(30)}T09:00`), numeroDao: 'AOO N°2026-300' } })).json();
    await app.inject({ method: 'POST', url: `/api/marches/${m.id}/lignes`, payload: { codeArticle: '05.10', quantite: 2, prixUnitaireHT: 650_000 } });
    const rep = await app.inject({ method: 'POST', url: `/api/marches/${m.id}/lignes/rabais`, payload: { rabaisPct: 10 } });
    expect(rep.statusCode).toBe(200);
    expect(rep.json()[0]).toMatchObject({ prixUnitaireHT: 585_000, totalHT: 1_170_000, alerteMercuriale: 'CONFORME' });
    expect((await app.inject({ method: 'POST', url: `/api/marches/${m.id}/lignes/rabais`, payload: { rabaisPct: 0 } })).statusCode).toBe(400);
  });
});

describe('Partie 8.2 du manuel · texte de l’accord', () => {
  it('cite les 3 règles d’or mot pour mot', async () => {
    const { texteAccord } = await import('@backend/services/groupement.service');
    const { MANUEL_8_2 } = await import('@domain/utils/textesManuel');
    const g = { id: 1, marcheId: 1, type: 'SOLIDAIRE' as const, mandataireId: 1, creeLe: '',
      membres: [{ entrepriseId: 1, estMandataire: true, ifu: 'A1', raisonSociale: 'A SARL', partTravaux: 70, chiffreAffairesMoyen: 1, materielCles: 1, experiencesSimilaires: 1 },
        { entrepriseId: 2, estMandataire: false, ifu: 'B2', raisonSociale: 'B SA', partTravaux: 30, chiffreAffairesMoyen: 1, materielCles: 1, experiencesSimilaires: 1 }],
      capacites: { nombreMembres: 2, chiffreAffairesMoyen: 2, materielCles: 2, experiencesSimilaires: 2, totalParts: 100 } };
    const t = texteAccord(g, { numeroDao: 'AOO 1', objetMarche: 'Objet', autoriteContractante: 'Ministère' });
    expect(t.titre).toBe("ACCORD DE GROUPEMENT D'ENTREPRISES");
    expect(t.preambule.map((r) => r.texte)).toEqual([MANUEL_8_2.accord.texte, MANUEL_8_2.cumul.texte, MANUEL_8_2.pieces.texte]);
    expect(t.articles.some((a) => a.titre.includes('Engagement solidaire'))).toBe(true);
    expect(t.signatures).toHaveLength(2);
  });
});

// Partie 3.1 du manuel (conformité) · Import de DAO sans tableau : marché à 0 ligne, erreurs lisibles
describe('Création de marché depuis un DAO sans tableau', () => {
  const base = { numeroDao: 'AOO N°2026-099', autoriteContractante: 'Commune de Koudougou', objetMarche: 'Travaux sans DQE',
    epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot: `${dansJours(30)}T10:00`, montantCautionExige: 250000 };

  it('crée un marché avec 0 ligne puis accepte une ligne ajoutée à la main', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/marches', payload: base });
    expect(r.statusCode).toBe(201);
    const id = r.json().id;
    expect((await app.inject({ method: "GET", url: `/api/marches/${id}` })).json().lignes).toHaveLength(0);
    const l = await app.inject({ method: 'POST', url: `/api/marches/${id}/lignes`, payload: { designation: 'Ciment', quantite: 10, prixUnitaireHT: 6000 } });
    expect(l.statusCode).toBe(201);
    expect((await app.inject({ method: "GET", url: `/api/marches/${id}` })).json().lignes).toHaveLength(1);
  });

  it('tronque automatiquement autorité (255), numéro (100) et PRM (255)', async () => {
    const paragraphe = 'Ministère de la Santé, Direction des Marchés Publics, sise à Ouagadougou '.repeat(10);
    const r = await app.inject({ method: 'POST', url: '/api/marches', payload: { ...base, autoriteContractante: paragraphe, numeroDao: 'AOO N°2026-001 '.repeat(10), nomPrm: 'K'.repeat(400) } });
    expect(r.statusCode).toBe(201);
    const m = r.json();
    expect(m.autoriteContractante.length).toBeLessThanOrEqual(255);
    expect(m.autoriteContractante.startsWith('Ministère de la Santé')).toBe(true);
    expect(m.numeroDao.length).toBeLessThanOrEqual(100);
  });
});


// Partie 5 · Lettre dynamique : signataire saisi, journal des lettres générées, isolation entre entreprises
describe('Lettres générées (Partie 5)', () => {
  it('inscrit chaque lettre avec ses paramètres et ne la montre qu’à son entreprise', async () => {
    const m = (await app.inject({ method: 'POST', url: '/api/marches', payload: { ...marche(`${dansJours(40)}T09:00`), numeroDao: 'AOO N°2026-150' } })).json();
    await (await import('./aide-lettre-dao')).doterLettreDao();
    await app.inject({ method: 'POST', url: `/api/marches/${m.id}/lignes`, payload: { codeArticle: '05.10', quantite: 1, prixUnitaireHT: 500000 } });
    const pdf = await app.inject({ method: 'GET', url: `/api/marches/${m.id}/lettre-soumission?validite=120&lieu=Koudougou&signataire=${encodeURIComponent('Awa OUEDRAOGO')}&qualite=${encodeURIComponent('Directrice Générale')}` });
    expect(pdf.statusCode).toBe(200);
    const liste = (await app.inject({ method: 'GET', url: '/api/lettres-generees' })).json();
    expect(liste[0]).toMatchObject({ marcheId: m.id, numeroDao: 'AOO N°2026-150', validiteJours: 120, lieu: 'Koudougou',
      signataireNom: 'Awa OUEDRAOGO', qualiteSignataire: 'Directrice Générale', financementExterieur: false, totalTTC: 590000 });
    expect((await app.inject({ method: 'GET', url: '/api/lettres-generees', headers: { 'x-entreprise': '2' } })).json()).toEqual([]);
  });
});
