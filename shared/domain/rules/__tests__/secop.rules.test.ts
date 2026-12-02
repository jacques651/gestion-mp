// Partie 7.2 — Tests des règles SECOP
import { describe, it, expect } from 'vitest';
import { calculerStatutPiece, verifierDossierComplet, verifierDossier, joursEntre } from '@domain/rules/secop.rules';

describe('calculerStatutPiece', () => {
  const ref = '2026-11-13';
  it('expire le jour même → encore valable (EXPIRE_BIENTOT, 0 jour)', () => {
    expect(calculerStatutPiece('2026-11-13', ref)).toEqual({ statut: 'EXPIRE_BIENTOT', joursRestants: 0 });
  });
  it('expirée hier → EXPIREE', () => {
    expect(calculerStatutPiece('2026-11-12', ref).statut).toBe('EXPIREE');
  });
  it('dans 30 jours → EXPIRE_BIENTOT', () => {
    expect(calculerStatutPiece('2026-12-13', ref).statut).toBe('EXPIRE_BIENTOT');
  });
  it('dans 31 jours → VALIDE', () => {
    expect(calculerStatutPiece('2026-12-14', ref)).toEqual({ statut: 'VALIDE', joursRestants: 31 });
  });
  it('date invalide → EXPIREE', () => {
    expect(calculerStatutPiece('abc', ref).statut).toBe('EXPIREE');
  });
  it('joursEntre traverse les changements de mois et d\'année', () => {
    expect(joursEntre('2026-12-31', '2027-01-01')).toBe(1);
  });
});

describe('verifierDossierComplet', () => {
  const pieces = [
    { typePiece: 'ASF' as const, dateExpiration: '2027-01-01' },
    { typePiece: 'CNSS' as const, dateExpiration: '2026-11-01' }, // expirée
    { typePiece: 'CNSS' as const, dateExpiration: '2027-02-01' }, // renouvelée
    { typePiece: 'AJE' as const, dateExpiration: '2026-12-01' },
    { typePiece: 'DRTSS' as const, dateExpiration: '2027-06-01' },
    { typePiece: 'RCCM' as const, dateExpiration: '2099-12-31' },
  ];
  it('signale les pièces manquantes à la date de dépôt', () => {
    expect(verifierDossierComplet(pieces, '2026-11-20')).toEqual({ complet: false, manquantes: ['CNF'] });
  });
  it('une pièce expirée avant la date de dépôt ne compte pas', () => {
    expect(verifierDossierComplet(pieces, '2026-12-15').manquantes).toEqual(['AJE', 'CNF']);
  });
  it('dossier complet', () => {
    const tous = [...pieces, { typePiece: 'CNF' as const, dateExpiration: '2027-01-01' }];
    expect(verifierDossierComplet(tous, '2026-11-20').complet).toBe(true);
  });
});

describe('verifierDossier (date limite du marché)', () => {
  const complet = [
    { typePiece: 'ASF' as const, dateExpiration: '2027-01-01' },
    { typePiece: 'CNSS' as const, dateExpiration: '2026-12-15' },
    { typePiece: 'AJE' as const, dateExpiration: '2027-03-01' },
    { typePiece: 'DRTSS' as const, dateExpiration: '2027-03-01' },
    { typePiece: 'RCCM' as const, dateExpiration: '2099-12-31' },
    { typePiece: 'CNF' as const, dateExpiration: '2026-12-31' },
  ];
  it('cas complet', () => {
    expect(verifierDossier(complet, '2026-12-15')).toEqual({ complet: true, piecesManquantes: [], piecesExpirees: [] });
  });
  it('cas pièce manquante', () => {
    const r = verifierDossier(complet.filter((p) => p.typePiece !== 'AJE'), '2026-12-01');
    expect(r).toEqual({ complet: false, piecesManquantes: ['AJE'], piecesExpirees: [] });
  });
  it('cas pièce expirée à la date limite (même si valide aujourd\'hui)', () => {
    const r = verifierDossier(complet, '2026-12-16');
    expect(r).toEqual({ complet: false, piecesManquantes: [], piecesExpirees: ['CNSS'] });
  });
  it('une pièce renouvelée couvre une ancienne pièce expirée', () => {
    const r = verifierDossier([...complet, { typePiece: 'CNSS' as const, dateExpiration: '2027-06-01' }], '2026-12-20');
    expect(r.complet).toBe(true);
  });
});
