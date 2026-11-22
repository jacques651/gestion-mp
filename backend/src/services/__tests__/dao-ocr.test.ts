// Partie 3.1 du manuel · Bascule automatique vers l'OCR : uniquement pour un PDF scanné, et jamais sans serveur OCR
// Le moteur OpenDataLoader est simulé : ces tests ne demandent ni Java, ni Python, ni vrai scan.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

// Faux convert : le 1er passage (natif) ne trouve aucun texte si le fichier s'appelle « scan », le passage OCR en trouve
const appels: { hybrid?: string; hybridMode?: string; hybridUrl?: string }[] = [];
vi.mock('@opendataloader/pdf', () => ({
  convert: vi.fn(async (fichiers: string[], o: { outputDir: string; hybrid?: string; hybridMode?: string; hybridUrl?: string }) => {
    appels.push({ hybrid: o.hybrid, hybridMode: o.hybridMode, hybridUrl: o.hybridUrl });
    const base = path.basename(fichiers[0], '.pdf');
    const scan = base.includes('scan') && !o.hybrid;
    const texte = scan ? '![image](page1.png)' : "Appel d'Offres Ouvert N°2026-077\nObjet : Construction d'une école\nDate limite de dépôt : 20 décembre 2026 à 09h00";
    fs.writeFileSync(path.join(o.outputDir, `${base}.md`), texte);
    fs.writeFileSync(path.join(o.outputDir, `${base}.json`), JSON.stringify({ kids: [] }));
  }),
}));

const { extraireDaoNatif, MESSAGE_OCR_ABSENT } = await import('@backend/services/dao-import.service');
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'gmp-ocr-'));
const fichier = (nom: string) => { const f = path.join(dossier, `${nom}.pdf`); fs.writeFileSync(f, '%PDF-1.4'); return f; };

let serveur: http.Server | null = null;
/** Faux serveur hybride OCR : ne répond qu'à /health. */
async function demarrerFauxOcr() {
  serveur = http.createServer((req, res) => { res.writeHead(req.url === '/health' ? 200 : 404).end('{"status":"ok"}'); });
  await new Promise<void>((ok) => serveur!.listen(0, '127.0.0.1', ok));
  process.env.OCR_URL = `http://127.0.0.1:${(serveur!.address() as { port: number }).port}`;
}
beforeEach(() => { appels.length = 0; });
afterEach(() => { delete process.env.OCR_URL; serveur?.close(); serveur = null; });

describe('Détection des DAO scannés', () => {
  it('PDF natif : un seul passage, en mode natif (OCR jamais appelé)', async () => {
    await demarrerFauxOcr();
    const r = await extraireDaoNatif(fichier('natif'));
    expect(appels).toEqual([{ hybrid: undefined, hybridMode: undefined, hybridUrl: undefined }]);
    expect(r.ocr).toBe(false);
  });

  it('PDF scanné (moins de 20 caractères) : bascule automatique sur l’OCR hybride', async () => {
    await demarrerFauxOcr();
    const r = await extraireDaoNatif(fichier('scan-1'));
    expect(appels).toHaveLength(2);
    expect(appels[0].hybrid).toBeUndefined();
    expect(appels[1]).toEqual({ hybrid: 'docling-fast', hybridMode: 'full', hybridUrl: process.env.OCR_URL });
    expect(r.ocr).toBe(true);
    expect(r.metadonnees.numeroDao).toBe('AOO N°2026-077');
    expect(r.avertissements.join(' ')).toContain('Texte obtenu par OCR');
  });

  it('PDF scanné sans module OCR : message « GESTION_MP.bat (option 3) », aucun passage OCR', async () => {
    process.env.OCR_URL = 'http://127.0.0.1:1'; // port fermé
    await expect(extraireDaoNatif(fichier('scan-2'))).rejects.toMatchObject({ statusCode: 503, code: 'OCR_INDISPONIBLE', message: MESSAGE_OCR_ABSENT });
    expect(MESSAGE_OCR_ABSENT).toBe('Ce DAO est un scan. Installez le module OCR avec GESTION_MP.bat (option 3).');
    expect(appels).toHaveLength(1);
  });
});
