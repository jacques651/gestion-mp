// Tableau de bord · statistiques par procédure, taux de réussite, projets en cours et jours restants
import { describe, expect, it } from 'vitest';
import { joursRestants, projetsEnCours, statistiquesProjets, statutProjet } from '@domain/rules/tableau-bord.rules';

const p = (id: number, typeProcedure: string | null, statutSoumission: string | null, dateLimiteDepot: string | null) => ({ id, typeProcedure, statutSoumission, dateLimiteDepot });
const projets = [p(1, 'AO', 'ATTRIBUE', null), p(2, 'AO', 'NON_RETENU', null), p(3, 'DPX', 'ATTRIBUE', null), p(4, 'DPX', null, '2026-12-20T09:00'), p(5, null, 'BROUILLON', '2026-12-05T09:00'), p(6, 'AMI', 'BROUILLON', null)];

describe('Tableau de bord', () => {
  it('compte par procédure et calcule le taux de réussite', () => {
    const s = statistiquesProjets(projets);
    expect(s.total).toBe(6);
    expect(s.parProcedure.find((x) => x.procedure === 'AO')?.nombre).toBe(2);
    expect(s.parProcedure.find((x) => x.procedure === null)?.nombre).toBe(1);
    expect(s.tauxReussite).toBe(67);
    expect(statistiquesProjets([]).tauxReussite).toBeNull();
  });
  it('liste les projets en montage, les plus urgents d’abord', () => {
    expect(projetsEnCours(projets).map((x) => x.id)).toEqual([5, 4, 6]);
    expect(statutProjet('XYZ')).toBe('BROUILLON');
  });
  it('calcule les jours restants avant le dépôt', () => {
    const auj = new Date(2026, 10, 30, 15);
    expect(joursRestants('2026-12-05T09:00', auj)).toBe(5);
    expect(joursRestants('2026-11-28T09:00', auj)).toBe(-2);
    expect(joursRestants(null, auj)).toBeNull();
  });
});
