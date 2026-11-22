// Partie 6.3 — Tests du simulateur de déboursé sec
import { describe, it, expect } from 'vitest';
import { appliquerRabais, calculerPrixVente, margeHorsFourchette, validerDebourse } from '@domain/rules/debourse.rules';

const base = { materiaux: 1_000_000, mainOeuvre: 0, materiel: 0, fraisGenerauxPct: 15, margePct: 10, regimeImposition: 'RNI' as const, financementExterieur: false };

describe('calculerPrixVente', () => {
  it('1 000 000 de matériaux, FG 15 %, marge 10 %, RNI', () => {
    expect(calculerPrixVente(base)).toEqual({
      debourseSec: 1_000_000, fraisGeneraux: 150_000, prixRevient: 1_150_000, marge: 115_000, prixVenteHTAvantRabais: 1_265_000, rabais: 0,
      prixVenteHT: 1_265_000, tva: 227_700, prixVenteTTC: 1_492_700, coefficientVente: 1.265,
    });
  });
  it('additionne matériaux, main-d’œuvre et matériel', () => {
    expect(calculerPrixVente({ ...base, mainOeuvre: 300_000, materiel: 200_000 }).debourseSec).toBe(1_500_000);
  });
  it('CSI ou financement extérieur : TVA nulle (calculerTVA)', () => {
    expect(calculerPrixVente({ ...base, regimeImposition: 'CSI' }).tva).toBe(0);
    expect(calculerPrixVente({ ...base, financementExterieur: true }).prixVenteTTC).toBe(1_265_000);
  });
  it('arrondi au franc CFA', () => {
    expect(calculerPrixVente({ ...base, materiaux: 333_333, fraisGenerauxPct: 12.5, margePct: 7 }).prixVenteHT).toBe(401_250); // DS 333 333 + FG 41 667 = 375 000 ; marge 26 250
  });
});

describe('validerDebourse', () => {
  it('refuse les montants négatifs et les pourcentages hors bornes', () => {
    expect(validerDebourse({ ...base, materiaux: -1, margePct: 2000 })).toHaveLength(2);
    expect(validerDebourse(base)).toEqual([]);
  });
});

describe('Partie 6.3 du manuel · marge et rabais', () => {
  it('alerte marge hors de 5 % à 15 %', () => {
    expect(margeHorsFourchette(20)).toBe(true);
    expect(margeHorsFourchette(4.9)).toBe(true);
    expect(margeHorsFourchette(5)).toBe(false);
    expect(margeHorsFourchette(15)).toBe(false);
  });
  it('rabais uniforme de 5 % sur le prix HT, TVA recalculée', () => {
    const r = calculerPrixVente({ ...base, rabaisPct: 5 });
    expect(r).toMatchObject({ prixVenteHTAvantRabais: 1_265_000, rabais: 63_250, prixVenteHT: 1_201_750, tva: 216_315, prixVenteTTC: 1_418_065 });
    expect(appliquerRabais(700_000, 10)).toBe(630_000);
    expect(validerDebourse({ ...base, rabaisPct: 100 })).toHaveLength(1);
  });
});
