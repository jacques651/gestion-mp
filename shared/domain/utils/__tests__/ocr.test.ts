// Partie 3.1 · Estimation de la durée de l'OCR
import { describe, it, expect } from 'vitest';
import { compterPagesPdf, estimationOcr } from '@domain/utils/ocr';

const pdf = (t: string) => new TextEncoder().encode(t);

describe('compterPagesPdf', () => {
  it('lit /Count de l’arbre des pages', () => {
    expect(compterPagesPdf(pdf('%PDF-1.4 2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 >> endobj'))).toBe(3);
    expect(compterPagesPdf(pdf('<< /Count 12 /Kids [] /Type /Pages >>'))).toBe(12);
  });
  it('compte les objets /Type /Page sinon, et null si illisible', () => {
    expect(compterPagesPdf(pdf('<< /Type /Page >> << /Type/Page /Parent 2 0 R >>'))).toBe(2);
    expect(compterPagesPdf(pdf('%PDF-1.7 flux compressé'))).toBeNull();
  });
});

describe('estimationOcr', () => {
  it('10 à 30 s par page, moins le temps écoulé', () => {
    expect(estimationOcr(4, 0)).toMatchObject({ minSec: 40, maxSec: 120, texte: '4 pages · temps restant estimé : 40 s à 2 min' });
    expect(estimationOcr(4, 60)).toMatchObject({ minSec: 0, maxSec: 60, texte: '4 pages · temps restant estimé : moins de 1 min' });
    expect(estimationOcr(4, 500).texte).toBe('Encore quelques instants…');
    expect(estimationOcr(null, 0).texte).toBe('Compter 10 à 30 secondes par page.');
  });
});
