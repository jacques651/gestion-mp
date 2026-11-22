// Partie 13.3 — Tests de verifierPrixMercuriale
import { describe, it, expect } from 'vitest';
import { verifierPrixMercuriale } from '@domain/rules';
import type { ArticleMercuriale } from '@domain/entities';

const article: ArticleMercuriale = {
  codeArticle: '12.04',
  designation: 'Article exemple',
  unite: 'Unité',
  epicentre: 'OUAGADOUGOU',
  anneeVersion: 2026,
  prixMinimum: 550000,
  prixMoyen: 625000,
  prixMaximum: 700000,
};

describe('verifierPrixMercuriale', () => {
  it('article absent → HORS_MERCURIALE', () => {
    expect(verifierPrixMercuriale(600000).statut).toBe('HORS_MERCURIALE');
  });
  it('705000 → DEPASSEMENT', () => {
    expect(verifierPrixMercuriale(705000, article).statut).toBe('DEPASSEMENT');
  });
  it('400000 → OFFRE_BASSE (< 437500)', () => {
    expect(verifierPrixMercuriale(400000, article).statut).toBe('OFFRE_BASSE');
  });
  it('600000 et 700000 → CONFORME', () => {
    expect(verifierPrixMercuriale(600000, article).statut).toBe('CONFORME');
    expect(verifierPrixMercuriale(700000, article).statut).toBe('CONFORME');
  });
  it('0 et -100 → DEPASSEMENT', () => {
    expect(verifierPrixMercuriale(0, article).statut).toBe('DEPASSEMENT');
    expect(verifierPrixMercuriale(-100, article).statut).toBe('DEPASSEMENT');
  });
  it('chaque résultat porte un message', () => {
    expect(verifierPrixMercuriale(600000, article).message).toBeTruthy();
  });
});
