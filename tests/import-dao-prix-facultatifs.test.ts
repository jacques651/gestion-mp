// Import DAO · prix facultatifs, colonne mercuriale conditionnelle, chapitres et quantités au format français
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { validerLigne } from '@backend/services/lignes.service';

const page = readFileSync('frontend/src/features/offres/ImportDaoPage.tsx', 'utf8');

describe('Import DAO · prix facultatifs', () => {
  it('accepte une ligne sans prix (0) à la création, refuse un prix négatif', () => {
    expect(validerLigne({ designation: 'Fouilles', quantite: 2, prixUnitaireHT: 0 })).toEqual([]);
    expect(validerLigne({ designation: 'Fouilles', quantite: 2, prixUnitaireHT: -1 })).toHaveLength(1);
    expect(validerLigne({ designation: 'Fouilles', quantite: 2 })).toHaveLength(1);
  });
  it('la page n’exige plus les prix et masque la colonne mercuriale inutile', () => {
    expect(page).not.toMatch(/prix unitaire HT sont obligatoires/);
    expect(page).toMatch(/avecMercuriale && <th/);
    expect(page).toMatch(/Aucune mercuriale importée/);
  });
  it('affiche les chapitres et les quantités avec une virgule', () => {
    expect(page).toMatch(/l\.chapitre !== lignes\[i - 1\]\?\.chapitre/);
    expect(page).toMatch(/replace\('\.', ','\)/);
  });
});
