// Partie 5.2 — Tests de nombreEnLettres
import { describe, it, expect } from 'vitest';
import { nombreEnLettres, formaterMontant } from '@domain/utils/nombreEnLettres';

describe('nombreEnLettres', () => {
  it('exemple du manuel : 2 950 000', () => {
    expect(nombreEnLettres(2_950_000)).toBe('Deux millions neuf cent cinquante mille');
  });
  it.each([
    [0, 'Zéro'], [1, 'Un'], [16, 'Seize'], [21, 'Vingt et un'], [71, 'Soixante et onze'],
    [72, 'Soixante-douze'], [80, 'Quatre-vingts'], [81, 'Quatre-vingt-un'], [91, 'Quatre-vingt-onze'],
    [100, 'Cent'], [200, 'Deux cents'], [201, 'Deux cent un'], [1000, 'Mille'], [1001, 'Mille un'],
    [80_000, 'Quatre-vingt mille'], [200_000, 'Deux cent mille'], [1_000_000, 'Un million'],
    [2_500_000, 'Deux millions cinq cent mille'], [300_000_000, 'Trois cents millions'],
    [1_180_000, 'Un million cent quatre-vingt mille'], [100_000_000, 'Cent millions'],
  ])('%i → %s', (n, attendu) => {
    expect(nombreEnLettres(n)).toBe(attendu);
  });
  it('refuse un montant invalide', () => {
    expect(() => nombreEnLettres(NaN)).toThrow();
  });
});

describe('formaterMontant', () => {
  it('sépare les milliers par des espaces', () => {
    expect(formaterMontant(2_950_000)).toBe('2 950 000');
  });
});
