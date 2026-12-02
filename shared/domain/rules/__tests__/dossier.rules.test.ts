// Étape 1 · Checklist du dossier : statut de chaque pièce et pourcentage de complétude
import { describe, it, expect } from 'vitest';
import { evaluerDossier, PIECES_DOSSIER, type EtatDonneesDossier } from '@domain/rules/dossier.rules';

const complet: EtatDonneesDossier = {
  dateLimite: '2026-12-15',
  entreprise: { ifu: 'IFU1', adresse: 'Ouaga', telephone: '76', email: 'a@b.bf', rccm: 'RC', qualiteSignataire: 'Gérante' },
  secop: { manquantes: [], expirees: [] },
  lignes: { nombre: 10, sansPrix: 0 },
  experts: { nombre: 2, sansDiplome: 0, alertesNonIgnorees: 0 },
  materiel: { exige: 3, manques: 0, sansJustificatif: 0 },
  references: 2,
  saisies: PIECES_DOSSIER.filter((p) => p.nature !== 'GENEREE').map((p) => ({ code: p.code, statut: p.nature === 'NEANT' ? 'NEANT' as const : 'JOINTE' as const })),
};
const statut = (e: EtatDonneesDossier, code: string) => evaluerDossier(e).elements.find((x) => x.code === code)!;

describe('Checklist du dossier', () => {
  it('dossier en ordre : 100 %, rien à compléter', () => {
    expect(evaluerDossier(complet)).toMatchObject({ pourcentage: 100, aCompleter: 0, complet: true });
  });

  it('dossier vide : chaque manque est signalé avec un message', () => {
    const vide: EtatDonneesDossier = { ...complet, entreprise: { ifu: null, adresse: null, telephone: null, email: null, rccm: null, qualiteSignataire: null },
      secop: { manquantes: ['ASF'], expirees: ['CNSS'] }, lignes: { nombre: 0, sansPrix: 0 }, experts: { nombre: 0, sansDiplome: 0, alertesNonIgnorees: 0 },
      materiel: { exige: 0, manques: 0, sansJustificatif: 0 }, references: 0, saisies: [] };
    const c = evaluerDossier(vide);
    expect(c.complet).toBe(false);
    expect(c.pourcentage).toBeLessThan(25);
    expect(statut(vide, 'SECOP_ASF').statut).toBe('A_COMPLETER');
    expect(statut(vide, 'SECOP_CNSS')).toMatchObject({ statut: 'EXPIREE' });
    expect(statut(vide, 'LETTRE_SOUMISSION').message).toBe('Aucune ligne dans l’offre financière.');
    expect(statut(vide, 'FORM_RENSEIGNEMENTS').message).toContain('IFU, RCCM, adresse');
    expect(statut(vide, 'LITIGES').message).toContain('NÉANT');
    expect(c.elements.every((e) => e.statut === 'OK' || e.message)).toBe(true);
  });

  it('NÉANT, non exigée (exclue du pourcentage) et pièce jointe expirée à la date limite', () => {
    const e: EtatDonneesDossier = { ...complet, saisies: [
      ...complet.saisies.filter((s) => !['CERTIFICAT_VISITE', 'GARANTIE', 'LITIGES'].includes(s.code)),
      { code: 'CERTIFICAT_VISITE', statut: 'NON_EXIGEE' },
      { code: 'LITIGES', statut: 'NEANT' },
      { code: 'GARANTIE', statut: 'JOINTE', nomOrigine: 'caution.pdf', dateExpiration: '2026-12-01' },
    ] };
    expect(statut(e, 'CERTIFICAT_VISITE').statut).toBe('NON_EXIGEE');
    expect(statut(e, 'LITIGES').statut).toBe('NEANT');
    expect(statut(e, 'GARANTIE')).toMatchObject({ statut: 'EXPIREE', nomOrigine: 'caution.pdf' });
    const c = evaluerDossier(e);
    expect(c.aCompleter).toBe(1);
    expect(c.pourcentage).toBe(Math.round(((PIECES_DOSSIER.length - 2) / (PIECES_DOSSIER.length - 1)) * 100));
  });

  it('données partielles : lignes sans prix, diplômes, matériel non couvert, alerte d’année non ignorée', () => {
    const e: EtatDonneesDossier = { ...complet, lignes: { nombre: 5, sansPrix: 2 }, experts: { nombre: 3, sansDiplome: 1, alertesNonIgnorees: 1 }, materiel: { exige: 4, manques: 2, sansJustificatif: 1 } };
    expect(statut(e, 'DQE').message).toBe('2 lignes sans prix unitaire.');
    expect(statut(e, 'DIPLOMES').message).toBe('1 diplôme à joindre.');
    expect(statut(e, 'PERSONNEL').message).toContain('année de diplôme');
    expect(statut(e, 'MATERIEL').message).toBe('2 matériels exigés non couverts par votre parc.');
    expect(statut(e, 'MATERIEL_JUSTIFICATIFS').statut).toBe('A_COMPLETER');
  });
});
