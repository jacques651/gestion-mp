// Partie 13.4 · Mercuriale : consultation stricte (épicentre + année) et refus d'un fichier qui ne correspond pas
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';

const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-merc-'));
process.env.DATA_DIR = dossier;

let app: FastifyInstance;
let client: { close(): Promise<void> };

const ENTETE = 'Code Article;Désignation;Unité;Prix Minimum;Prix Moyen;Prix Maximum';
/** Corps multipart construit à la main (champs puis fichier). */
function multipart(champs: Record<string, string>, nomFichier: string, contenu: string) {
  const b = '----gmptest';
  const parts = Object.entries(champs).map(([k, v]) => `--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`);
  parts.push(`--${b}\r\nContent-Disposition: form-data; name="fichier"; filename="${nomFichier}"\r\nContent-Type: text/csv\r\n\r\n${contenu}\r\n--${b}--\r\n`);
  return { payload: parts.join(''), headers: { 'content-type': `multipart/form-data; boundary=${b}` } };
}
const importer = (epicentre: string, annee: number, nom: string, lignes: string[]) =>
  app.inject({ method: 'POST', url: '/api/mercuriale/import', ...multipart({ epicentre, anneeVersion: String(annee) }, nom, [ENTETE, ...lignes].join('\r\n')) });

beforeAll(async () => {
  const dbMod = await import('@backend/db/index');
  client = dbMod.client;
  await dbMod.initDB();
  app = Fastify();
  app.addHook('preHandler', async (req) => { req.user = { userId: 1, entrepriseId: 1, role: 'ADMIN' }; });
  await app.register((await import('@backend/routes/mercuriale.routes')).mercurialeRoutes);
  await app.ready();
});
afterAll(async () => { await app.close(); await client.close(); fs.rmSync(dossier, { recursive: true, force: true }); });

describe('Import et consultation de la mercuriale', () => {
  it('importe deux mercuriales distinctes', async () => {
    expect((await importer('OUAGADOUGOU', 2026, 'mercuriale_ouagadougou_2026.csv', [
      '12.04;Ordinateur portable;Unité;450000;525000;600000', '12.05;Imprimante laser;Unité;150000;175000;200000', '05.01;Ciment CPJ 45;Tonne;95000;100000;110000',
    ])).statusCode).toBe(200);
    expect((await importer('OUAGADOUGOU', 2025, 'mercuriale.csv', ['12.04;Ordinateur portable;Unité;400000;500000;580000'])).statusCode).toBe(200);
  });

  it('refuse un fichier d\'une autre année ou d\'un autre épicentre (422, rien enregistré)', async () => {
    const r1 = await importer('OUAGADOUGOU', 2026, 'Mercuriale_2024.csv', ['99.01;Article piege;Unité;1;2;3']);
    expect(r1.statusCode).toBe(422);
    expect(r1.json().erreur).toMatch(/année 2024 au lieu de 2026/);
    const r2 = await importer('OUAGADOUGOU', 2026, 'mercuriale_bobo-dioulasso.csv', ['99.01;Article piege;Unité;1;2;3']);
    expect(r2.statusCode).toBe(422);
    const c = (await app.inject({ method: 'GET', url: '/api/mercuriale/consulter?epicentre=OUAGADOUGOU&annee=2026&q=piege' })).json();
    expect(c.articles).toHaveLength(0);
  });

  it('liste les versions disponibles', async () => {
    const v = (await app.inject({ method: 'GET', url: '/api/mercuriale/versions' })).json();
    expect(v).toEqual(expect.arrayContaining([
      // Historique · chaque import est une version (avec fichier, date et mention « en vigueur »)
      expect.objectContaining({ epicentre: 'OUAGADOUGOU', anneeVersion: 2026, nombreArticles: 3, enVigueur: true }),
      expect.objectContaining({ epicentre: 'OUAGADOUGOU', anneeVersion: 2025, nombreArticles: 1, enVigueur: false }),
    ]));
  });

  it('n\'affiche que la mercuriale choisie, avec recherche et catégorie', async () => {
    const get = (q: string) => app.inject({ method: 'GET', url: `/api/mercuriale/consulter?${q}` }).then((r) => r.json());
    const tout = await get('epicentre=OUAGADOUGOU&annee=2026');
    expect(tout.total).toBe(3);
    expect(tout.articles.every((a: { anneeVersion: number }) => a.anneeVersion === 2026)).toBe(true);
    expect(tout.categories).toEqual(['05', '12']);
    expect((await get('epicentre=OUAGADOUGOU&annee=2025')).articles[0].prixMaximum).toBe(580000);
    expect((await get('epicentre=OUAGADOUGOU&annee=2026&q=imprimante')).articles.map((a: { codeArticle: string }) => a.codeArticle)).toEqual(['12.05']);
    expect((await get('epicentre=OUAGADOUGOU&annee=2026&categorie=05')).articles).toHaveLength(1);
    expect((await get('epicentre=BOBO-DIOULASSO&annee=2026')).total).toBe(0);
    expect((await app.inject({ method: 'GET', url: '/api/mercuriale/consulter?epicentre=OUAGADOUGOU' })).statusCode).toBe(400);
  });
});
