// Partie 3.1 · Import de DAO : 3 étapes affichées, estimation du temps d'OCR, message d'installation (option 3)
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compterPagesPdf } from '@domain/utils/ocr';

const source = readFileSync(new URL('../frontend/src/features/offres/ImportDaoPage.tsx', import.meta.url), 'utf8');

describe('Indicateur de progression de l’import', () => {
  it('enchaîne Analyse, Scan détecté (OCR) puis Extraction des tableaux', () => {
    for (const t of ["'Analyse du PDF…'", "'Scan détecté. OCR en cours…'", "'Extraction des tableaux…'"]) expect(source).toContain(t);
    // Natif d'abord ; l'OCR n'est demandé qu'après la réponse SCAN_DETECTE du serveur
    expect(source.indexOf('analyserDao(fichier, false)')).toBeLessThan(source.indexOf("e.code === 'SCAN_DETECTE'"));
    expect(source.indexOf("e.code === 'SCAN_DETECTE'")).toBeLessThan(source.indexOf('analyserDao(fichier, true)'));
  });
  it('estime le temps restant d’après le nombre de pages', () => {
    expect(source).toContain('estimationOcr(pages');
    expect(source).toContain('compterPagesPdf(new Uint8Array(b))');
  });
  it('compte les pages des PDF d’essai', () => {
    for (const f of ['../data/test-dao.pdf', '../scripts/ocr/echantillon-scan.pdf']) {
      const u = new URL(f, import.meta.url);
      if (existsSync(u)) expect(compterPagesPdf(new Uint8Array(readFileSync(u)))).toBeGreaterThan(0);
    }
  });
  it('les deux menus GESTION_MP.bat proposent l’OCR en option 3', () => {
    const docker = readFileSync(new URL('../scripts/demarrer.ps1', import.meta.url), 'utf8');
    const portable = readFileSync(new URL('../scripts/portable/gestion-mp.ps1', import.meta.url), 'utf8');
    expect(docker).toMatch(/'  3\. Installer l''OCR/);
    expect(portable).toMatch(/'  3\. Installer l''OCR/);
    expect(portable).toContain("'3' { Installer-Ocr }");
    expect(portable).toContain('-DemarrageAuto');
    const kit = readFileSync(new URL('../scripts/Preparer_Kit_Portable.ps1', import.meta.url), 'utf8');
    expect(kit).toContain('installer-ocr.ps1');
  });
});
