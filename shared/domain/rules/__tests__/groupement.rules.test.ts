// Partie 8 — Tests des règles de groupement
import { describe, it, expect } from 'vitest';
import { consoliderCapacites, validerGroupement } from '@domain/rules/groupement.rules';

const m = (ifu: string, part: number, ca = 0) =>
  ({ ifu, raisonSociale: `ENT ${ifu}`, partTravaux: part, chiffreAffairesMoyen: ca, materielCles: 2, experiencesSimilaires: 1 });

describe('validerGroupement', () => {
  it('groupement valide', () => {
    expect(validerGroupement('SOLIDAIRE', [m('A1', 60), m('B2', 40)], 'a1')).toEqual([]);
  });
  it('total des parts différent de 100 %', () => {
    expect(validerGroupement('CONJOINT', [m('A1', 60), m('B2', 30)], 'A1').join()).toContain('100 %');
  });
  it('un seul membre, IFU en double, mandataire absent, type inconnu', () => {
    expect(validerGroupement('SOLIDAIRE', [m('A1', 100)], 'A1')).toContain('au moins 2 membres');
    expect(validerGroupement('SOLIDAIRE', [m('A1', 50), m('a1', 50)], 'A1').join()).toContain('deux fois');
    expect(validerGroupement('SOLIDAIRE', [m('B2', 50), m('C3', 50)], 'A1').join()).toContain('mandataire');
    expect(validerGroupement('AUTRE', [m('A1', 50), m('B2', 50)], 'A1').join()).toContain('SOLIDAIRE ou CONJOINT');
  });
});

describe('consoliderCapacites', () => {
  it('additionne les capacités des membres', () => {
    expect(consoliderCapacites([m('A1', 60, 300_000_000), m('B2', 40, 150_000_000)])).toEqual({
      nombreMembres: 2, chiffreAffairesMoyen: 450_000_000, materielCles: 4, experiencesSimilaires: 2, totalParts: 100,
    });
  });
});
