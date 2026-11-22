// Partie 13.3 · Comparateur de prix : niveaux rouge / orange / vert et option « Utiliser la mercuriale »
import { describe, it, expect } from 'vitest';
import { comparerPrix } from '@domain/rules';
import type { ArticleMercuriale } from '@domain/entities';

const article: ArticleMercuriale = { codeArticle: '12.04', designation: 'Ordinateur portable', unite: 'Unité', epicentre: 'OUAGADOUGOU',
  anneeVersion: 2026, prixMinimum: 450000, prixMoyen: 500000, prixMaximum: 600000 };

describe('comparerPrix', () => {
  it('rouge au-dessus du maximum (surfacturation)', () => {
    const r = comparerPrix(650000, 2, article, true);
    expect(r.niveau).toBe('ROUGE');
    expect(r.totalSaisi).toBe(1300000);
    expect(r.ecartMoyenPct).toBe(30);
  });
  it('orange sous 70 % du moyen (offre anormalement basse)', () => {
    const r = comparerPrix(340000, 1, article, true);
    expect(r.niveau).toBe('ORANGE');
    expect(r.seuilBas).toBe(350000);
  });
  it('vert dans la fourchette, maximum compris', () => {
    expect(comparerPrix(600000, 1, article, true).niveau).toBe('VERT');
    expect(comparerPrix(350000, 1, article, true).niveau).toBe('VERT');
  });
  it('neutre si la mercuriale n’est pas utilisée, même au-dessus du maximum', () => {
    const r = comparerPrix(900000, 3, article, false);
    expect(r.niveau).toBe('NEUTRE');
    expect(r.statut).toBeNull();
    expect(r.totalSaisi).toBe(2700000);
  });
  it('neutre (hors mercuriale) si l’article est introuvable', () => {
    expect(comparerPrix(100, 1, undefined, true)).toMatchObject({ niveau: 'NEUTRE', statut: 'HORS_MERCURIALE' });
  });
  it('position de la jauge bornée entre 0 et 100 %', () => {
    expect(comparerPrix(10_000_000, 1, article, true).positionPct).toBe(100);
    expect(comparerPrix(360000, 1, article, true).positionPct).toBe(50);
  });
});
