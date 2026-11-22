// Partie 14.1 — Tests de calculerTVA / calculerTTC
import { describe, it, expect } from 'vitest';
import { calculerTVA, calculerTTC } from '@domain/rules';

describe('calculerTVA', () => {
  it('RNI, financement national → 18 %', () => {
    expect(calculerTVA(1_000_000, 'RNI', false)).toBe(180_000);
  });
  it('CSI → 0', () => {
    expect(calculerTVA(1_000_000, 'CSI', false)).toBe(0);
  });
  it('financement extérieur → 0', () => {
    expect(calculerTVA(1_000_000, 'RNI', true)).toBe(0);
  });
  it('montant invalide → 0', () => {
    expect(calculerTVA(0, 'RNI', false)).toBe(0);
    expect(calculerTVA(-500, 'RNI', false)).toBe(0);
  });
});

describe('calculerTTC', () => {
  it('RNI → HT + 18 %', () => {
    expect(calculerTTC(1_000_000, 'RNI', false)).toBe(1_180_000);
  });
  it('CSI → TTC = HT', () => {
    expect(calculerTTC(1_000_000, 'CSI', false)).toBe(1_000_000);
  });
  it('Partie 14.2 : 2 500 000 HT → 2 950 000 TTC', () => {
    expect(calculerTTC(2_500_000, 'RNI', false)).toBe(2_950_000);
  });
});
