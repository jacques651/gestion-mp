// Partie 3.1 du manuel (conformité) — Tests de l'import de DAO natifs
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { extraireMetadonnees, lignesDuTableau, lireDateFr, lireMontantDao } from '@backend/services/dao-parser';

describe('extraireMetadonnees (expressions régulières)', () => {
  it('DAO du format habituel', () => {
    const texte = `# MINISTERE DE LA SANTE
Dossier d'Appel d'Offres Ouvert N°2026-042
## Objet : Fourniture de matériel informatique
Date limite de dépôt des offres : 15 décembre 2026 à 9 heures. Montant de la garantie de soumission : 400 000 F CFA.`;
    expect(extraireMetadonnees(texte)).toEqual({
      numeroDao: 'AOO N°2026-042', autorite: 'Ministere de la Sante', objet: 'Fourniture de matériel informatique',
      dateLimite: '2026-12-15', heureLimite: '09:00', caution: 400000,
    });
  });
  it('variantes : autorité explicite, date numérique, demande de prix, caution sans espace', () => {
    const texte = `Autorité contractante : Commune de Bobo-Dioulasso
Demande de prix n° 2026-07/CBD/SG
Date limite de remise des offres : le 03/02/2027 à 10h30
La caution de soumission est fixée à 150.000 FCFA`;
    expect(extraireMetadonnees(texte)).toMatchObject({
      autorite: 'Commune de Bobo-Dioulasso', numeroDao: 'DPX N°2026-07/CBD/SG', dateLimite: '2027-02-03', heureLimite: '10:30', caution: 150000,
    });
  });
  it('texte sans DAO : aucune métadonnée', () => {
    expect(extraireMetadonnees('Compte rendu de réunion du personnel.')).toEqual({});
  });
  it('utilitaires', () => {
    expect(lireDateFr('le 1er mars 2027')).toBe('2027-03-01');
    expect(lireMontantDao('1 250 000')).toBe(1250000);
    expect(lireMontantDao('abc')).toBeNaN();
  });
});

describe('lignesDuTableau (JSON OpenDataLoader)', () => {
  const cellule = (t: string) => ({ type: 'table cell', kids: [{ type: 'paragraph', content: t }] });
  const tableau = (lignes: string[][]) => ({ type: 'table', rows: lignes.map((l) => ({ cells: l.map(cellule) })) });

  it('reconstruit N°, Désignation, Unité, Quantité et ignore les totaux', () => {
    const t = tableau([['N°', 'Désignation', 'Unité', 'Qté'], ['1', 'Ciment CPJ 45', 'Sac', '600'], ['2', 'Fer HA 10', 'Barre', '1 200'], ['', 'Total', '', '1800']]);
    expect(lignesDuTableau(t)).toEqual([
      { numero: '1', designation: 'Ciment CPJ 45', unite: 'Sac', quantite: 600 },
      { numero: '2', designation: 'Fer HA 10', unite: 'Barre', quantite: 1200 },
    ]);
  });
  it('un tableau sans colonnes Désignation et Quantité est ignoré', () => {
    expect(lignesDuTableau(tableau([['Nom', 'Téléphone'], ['A', '70 00 00 00']]))).toBeNull();
  });
});

// Test d'intégration avec le moteur Java : ignoré si Java est absent du poste
const javaDispo = spawnSync('java', ['-version']).status === 0;
const pdfTest = path.resolve(__dirname, '../../../../data/test-dao.pdf');
describe.skipIf(!javaDispo || !fs.existsSync(pdfTest))('extraireDaoNatif (OpenDataLoader, mode natif)', () => {
  it('data/test-dao.pdf : métadonnées et tableau 4 lignes', async () => {
    const { extraireDaoNatif } = await import('@backend/services/dao-import.service');
    const r = await extraireDaoNatif(pdfTest);
    expect(r.metadonnees).toMatchObject({ numeroDao: 'AOO N°2026-042', dateLimite: '2026-12-15', caution: 400000 });
    expect(r.tableaux).toHaveLength(1);
    expect(r.tableaux[0].lignes).toHaveLength(4);
    expect(r.tableaux[0].lignes[3]).toMatchObject({ designation: 'Rame de papier A4', unite: 'Rame', quantite: 200 });
  }, 60_000);
  // Partie 3.1 du manuel (conformité) · Bascule OCR : uniquement pour un scan, message clair si le module est absent
  const scanne = path.resolve(path.dirname(pdfTest), 'test-dao-scanne.pdf');
  it.skipIf(!fs.existsSync(scanne))('PDF scanné sans module OCR : message d\'installation (503)', async () => {
    const { extraireDaoNatif, MESSAGE_OCR_ABSENT } = await import('@backend/services/dao-import.service');
    process.env.OCR_URL = 'http://127.0.0.1:1'; // port fermé : serveur OCR absent
    try {
      await expect(extraireDaoNatif(scanne)).rejects.toMatchObject({ statusCode: 503, code: 'OCR_INDISPONIBLE', message: MESSAGE_OCR_ABSENT });
    } finally { delete process.env.OCR_URL; }
  }, 60_000);
  it.skipIf(!fs.existsSync(scanne))('PDF scanné, serveur OCR présent, diagnostic seul : SCAN_DETECTE', async () => {
    const { extraireDaoNatif } = await import('@backend/services/dao-import.service');
    // Faux serveur hybride : ne répond qu'à /health
    const serveur = http.createServer((req, res) => { res.writeHead(req.url === '/health' ? 200 : 404).end('{"status":"ok"}'); });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    process.env.OCR_URL = `http://127.0.0.1:${(serveur.address() as { port: number }).port}`;
    try {
      await expect(extraireDaoNatif(scanne, { ocr: false })).rejects.toMatchObject({ code: 'SCAN_DETECTE' });
    } finally { delete process.env.OCR_URL; serveur.close(); }
  }, 60_000);
  it('PDF natif : jamais d\'OCR (mode natif par défaut)', async () => {
    const { extraireDaoNatif } = await import('@backend/services/dao-import.service');
    process.env.OCR_URL = 'http://127.0.0.1:1';
    try { expect((await extraireDaoNatif(pdfTest)).ocr).toBe(false); } finally { delete process.env.OCR_URL; }
  }, 60_000);
});
