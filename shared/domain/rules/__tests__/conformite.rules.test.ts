// Partie 3.1 — Tests de estDispenseExperience
import { describe, it, expect } from 'vitest';
import { estDispenseExperience } from '@domain/rules';

describe('estDispenseExperience', () => {
  it('jeune PME, exactement 300 M → true', () => {
    expect(estDispenseExperience(true, 300_000_000)).toBe(true);
  });
  it('jeune PME, 150 M → true', () => {
    expect(estDispenseExperience(true, 150_000_000)).toBe(true);
  });
  it('jeune PME, 300 M + 1 → false', () => {
    expect(estDispenseExperience(true, 300_000_001)).toBe(false);
  });
  it('pas jeune PME → false', () => {
    expect(estDispenseExperience(false, 100_000_000)).toBe(false);
  });
  it('montants invalides → false', () => {
    expect(estDispenseExperience(true, -1)).toBe(false);
    expect(estDispenseExperience(true, NaN)).toBe(false);
  });
});
