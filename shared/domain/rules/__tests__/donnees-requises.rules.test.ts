// Partie 10 du manuel · Données requises : statut de chaque élément et compteur global
import { describe, it, expect } from 'vitest';
import { etatDonneesRequises, type FaitsDossier } from '@domain/rules';

const complet: FaitsDossier = {
  nombreMarches: 2, epicentreReference: 'OUAGADOUGOU', annee: 2026,
  versionsMercuriale: [{ epicentre: 'OUAGADOUGOU', anneeVersion: 2026 }],
  pieces: (['ASF', 'CNSS', 'AJE', 'DRTSS', 'RCCM', 'CNF'] as const).map((typePiece) => ({ typePiece, dateExpiration: '2027-01-01' })),
  dateReference: '2026-11-22',
  entreprise: { ifu: '00012345A', rccm: 'BF-OUA-2020-B-123', adresse: '01 BP 100 Ouagadougou' },
};
const statut = (f: FaitsDossier, cle: string) => etatDonneesRequises(f).elements.find((e) => e.cle === cle)!.statut;

describe('etatDonneesRequises', () => {
  it('tout présent : 4/4 (CV et références à venir, non comptés)', () => {
    const e = etatDonneesRequises(complet);
    expect(e).toMatchObject({ prets: 4, total: 4 });
    expect(e.elements.map((x) => x.statut)).toEqual(['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT', 'A_VENIR', 'A_VENIR']);
  });
  it('aucun marché : DAO manquant', () => {
    expect(statut({ ...complet, nombreMarches: 0 }, 'dao')).toBe('MANQUANT');
  });
  it('mercuriale d’une autre année : manquante, années disponibles indiquées', () => {
    const f = { ...complet, versionsMercuriale: [{ epicentre: 'OUAGADOUGOU', anneeVersion: 2025 }] };
    expect(statut(f, 'mercuriale')).toBe('MANQUANT');
    expect(etatDonneesRequises(f).elements[1].detail).toContain('disponible : 2025');
  });
  it('pièce expirée : SECOP manquant avec le nom de la pièce', () => {
    const f = { ...complet, pieces: complet.pieces.map((p) => (p.typePiece === 'CNSS' ? { ...p, dateExpiration: '2026-01-01' } : p)) };
    expect(statut(f, 'secop')).toBe('MANQUANT');
    expect(etatDonneesRequises(f).elements[2].detail).toContain('CNSS');
  });
  it('fiche entreprise sans RCCM ni adresse : à compléter', () => {
    const f = { ...complet, entreprise: { ifu: '1', rccm: '', adresse: null } };
    expect(etatDonneesRequises(f)).toMatchObject({ prets: 3, total: 4 });
    expect(etatDonneesRequises(f).elements[3].detail).toBe('À compléter : RCCM, adresse.');
  });
});
