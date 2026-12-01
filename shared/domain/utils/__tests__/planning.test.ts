// Planning · échelle selon le délai, dates réelles, date de démarrage exigée pour un délai court
import { describe, expect, it } from 'vitest';
import { dateFin, echellePlanning } from '@domain/utils/planning';
import { evaluerDossier, type EtatDonneesDossier } from '@domain/rules/dossier.rules';

describe('Échelle du planning', () => {
  it('délai court : jour par jour, avec la période réelle', () => {
    const e = echellePlanning(4, '2027-01-05');
    expect(e.pas).toBe(1);
    expect(e.colonnes).toEqual([{ libelle: 'mar.', date: '05/01' }, { libelle: 'mer.', date: '06/01' }, { libelle: 'jeu.', date: '07/01' }, { libelle: 'ven.', date: '08/01' }]);
    expect(e.periode).toBe('du 05/01/2027 au 08/01/2027 (4 jours)');
    expect(echellePlanning(4).demarrageManquant).toBe(true);
    expect(dateFin('2027-01-05', 4)).toBe('2027-01-08');
  });
  it('90 jours : semaines S1 à S13 sans date exigée ; au-delà de 6 mois : mois', () => {
    const e = echellePlanning(90);
    expect(e.pas).toBe(7);
    expect(e.colonnes.map((c) => c.libelle)).toEqual(Array.from({ length: 13 }, (_, i) => `S${i + 1}`));
    expect(e.demarrageManquant).toBe(false);
    expect(echellePlanning(90, '2027-01-04').colonnes[1]).toEqual({ libelle: 'S2', date: '11/01' });
    expect(echellePlanning(240, '2027-01-04').colonnes.slice(0, 2).map((c) => c.libelle)).toEqual(['janv. 27', 'févr. 27']);
  });
  it('checklist : délai court sans date de démarrage signalé', () => {
    const base: EtatDonneesDossier = { dateLimite: '2026-12-15', entreprise: { ifu: 'I', adresse: 'A', telephone: 'T', email: 'E', rccm: 'R', qualiteSignataire: 'G' },
      secop: { manquantes: [], expirees: [] }, lignes: { nombre: 1, sansPrix: 0 }, experts: { nombre: 1, sansDiplome: 0, alertesNonIgnorees: 0 },
      materiel: { exige: 1, manques: 0, sansJustificatif: 0 }, references: 1, delaiJours: 4, dateDemarrage: null, saisies: [] };
    const planning = (e: EtatDonneesDossier) => evaluerDossier(e).elements.find((x) => x.code === 'PLANNING')!;
    expect(planning(base).message).toContain('saisissez la date de démarrage');
    expect(planning({ ...base, dateDemarrage: '2027-01-05' }).statut).toBe('OK');
    expect(planning({ ...base, delaiJours: 90 }).statut).toBe('OK');
  });
});
