// Partie 10 du manuel (Checklist) — Tests des utilitaires du dossier
import { describe, it, expect } from 'vitest';
import { nettoyerNomFichier, versCsv, nombreCsv } from '@domain/utils/dossier';

describe('nettoyerNomFichier', () => {
  it('retire accents, symboles et espaces', () => {
    expect(nettoyerNomFichier('AOO N°2026-042')).toBe('AOO_N2026-042');
    expect(nettoyerNomFichier('DAO/Ministère de l’Éducation #12')).toBe('DAO_Ministere_de_l_Education_12');
    expect(nettoyerNomFichier('***')).toBe('sans_numero');
  });
});

describe('versCsv', () => {
  it('BOM UTF-8, séparateur « ; », virgule décimale, guillemets échappés', () => {
    const csv = versCsv(['A', 'B'], [['Ciment "CPJ 45"; sac', 6000.5]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toBe('﻿A;B\r\n"Ciment ""CPJ 45""; sac";6000,5\r\n');
    expect(nombreCsv(1234.567)).toBe('1234,57');
  });
});
