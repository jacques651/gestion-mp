// Partie 13.4 — Tests du lecteur de mercuriale (aucune base requise)
import { describe, it, expect } from 'vitest';
import { analyserTableau, lireCsv, lireMontant, normaliserEntete } from '@backend/services/mercuriale-import.parser';

describe('normaliserEntete / lireMontant', () => {
  it('normalise accents, casse et espaces', () => {
    expect(normaliserEntete(' Désignation ')).toBe('designation');
    expect(normaliserEntete('PRIX_MOYEN')).toBe('prixmoyen');
  });
  it('lit les montants français et anglais', () => {
    expect(lireMontant('625 000')).toBe(625000);
    expect(lireMontant('625000,50')).toBe(625000.5);
    expect(lireMontant('625,000.50')).toBe(625000.5);
    expect(lireMontant(700000)).toBe(700000);
    expect(lireMontant('abc')).toBeNaN();
  });
});

describe('lireCsv + analyserTableau', () => {
  const entete = 'Code Article;Désignation;Unité;Prix Minimum;Prix Moyen;Prix Maximum';

  it('accepte les lignes valides, saute et signale les invalides', () => {
    const csv = [
      entete,
      '12.04;"Article ; exemple";Unité;550 000;625 000;700 000',
      '12.05;Ligne cassée;Unité;abc;10;20',
      '12.06;Prix incohérents;Unité;900;500;700',
      '',
    ].join('\r\n');
    const r = analyserTableau(lireCsv(csv));
    expect(r.total).toBe(3);
    expect(r.lignes).toHaveLength(1);
    expect(r.lignes[0]).toMatchObject({ codeArticle: '12.04', designation: 'Article ; exemple', prixMoyen: 625000 });
    expect(r.erreurs).toHaveLength(2);
    expect(r.erreurs[0]).toContain('Ligne 3');
  });

  it('détecte le séparateur virgule', () => {
    const r = analyserTableau(lireCsv('Code Article,Désignation,Unité,Prix Minimum,Prix Moyen,Prix Maximum\n1,A,U,1,2,3'));
    expect(r.lignes).toHaveLength(1);
  });

  it('signale les colonnes manquantes sans planter', () => {
    const r = analyserTableau(lireCsv('Code;Nom\n1;A'));
    expect(r.lignes).toHaveLength(0);
    expect(r.erreurs[0]).toContain('Colonnes manquantes');
  });
});

// Partie 13.4 · Fichier commençant par des lignes de titre (année, épicentre)
describe('analyserTableau avec titre', () => {
  it('trouve les en-têtes sous le titre et renvoie le texte du titre', () => {
    const r = analyserTableau([
      ['MERCURIALE DES PRIX 2026'],
      ['Épicentre : OUAGADOUGOU'],
      ['Code Article', 'Désignation', 'Unité', 'Prix Minimum', 'Prix Moyen', 'Prix Maximum'],
      ['12.04', 'Article exemple', 'Unité', 550000, 625000, 700000],
    ]);
    expect(r.lignes).toHaveLength(1);
    expect(r.titre).toBe('MERCURIALE DES PRIX 2026 Épicentre : OUAGADOUGOU');
  });
});
