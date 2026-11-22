// Partie 13.4 · Filtrage strict : le fichier importé doit correspondre à l'épicentre et à l'année choisis
import { describe, it, expect } from 'vitest';
import { anneesCitees, categorieArticle, epicentresCites, verifierCorrespondanceMercuriale } from '@domain/rules';

describe('anneesCitees / epicentresCites', () => {
  it('repère les années et les épicentres, sans accents ni tirets', () => {
    expect(anneesCitees('mercuriale_2025_v2 (copie 2026)')).toEqual([2025, 2026]);
    expect(anneesCitees('prix 120254 ref')).toEqual([]);
    expect(epicentresCites('Mercuriale Bobo Dioulasso')).toEqual(['BOBO-DIOULASSO']);
    expect(epicentresCites("fada_ngourma")).toEqual(["FADA N'GOURMA"]);
  });
});

describe('verifierCorrespondanceMercuriale', () => {
  const ok = (nomFichier: string, titre = '') => verifierCorrespondanceMercuriale({ nomFichier, titre }, 'OUAGADOUGOU', 2026);
  it('accepte un fichier sans indication ou qui correspond', () => {
    expect(ok('mercuriale.xlsx')).toBeNull();
    expect(ok('Mercuriale_OUAGADOUGOU_2026.xlsx')).toBeNull();
    expect(ok('prix.csv', 'MERCURIALE DES PRIX 2026 · Ouagadougou')).toBeNull();
  });
  it('refuse une autre année (nom du fichier ou titre)', () => {
    expect(ok('Mercuriale_OUAGADOUGOU_2025.xlsx')).toMatch(/année 2025 au lieu de 2026/);
    expect(ok('prix.xlsx', 'Mercuriale des prix 2024')).toMatch(/année 2024/);
  });
  it('refuse un autre épicentre', () => {
    expect(ok('mercuriale-bobo-dioulasso-2026.csv')).toMatch(/épicentre BOBO-DIOULASSO au lieu de OUAGADOUGOU/);
  });
});

describe('categorieArticle', () => {
  it('prend le chapitre du code', () => {
    expect(categorieArticle('12.04')).toBe('12');
    expect(categorieArticle('B-07')).toBe('B');
    expect(categorieArticle('0503')).toBe('0503');
  });
});
