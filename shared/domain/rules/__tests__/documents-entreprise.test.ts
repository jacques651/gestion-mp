// Documents générés : planning (phases, délai), méthodologie par chapitre, engagement, procuration, checklist
import { describe, it, expect } from 'vitest';
import { construireEngagement, construireMethodologie, construireProcuration, phaseChapitre, planifier } from '@domain/utils/documents-entreprise';
import { evaluerDossier, PIECES_DOSSIER, type EtatDonneesDossier } from '@domain/rules/dossier.rules';
import type { DonneesFormulaire } from '@domain/utils/formulaires';

const d: DonneesFormulaire = {
  entreprise: { raisonSociale: 'AGRIDI SARL', adresse: '02 BP 5997', telephone: '76', email: null, ifu: '00030478T', rccm: null, signataireNom: 'SAWADOGO Tongnoma Sonia Karelle', qualiteSignataire: 'Gérante' },
  marche: { numeroDao: 'DPX N°2026-003', objetMarche: 'Travaux de construction de salles de classes', autoriteContractante: 'Commune de Boussouma', lot: 'Lot 1 : Zanzi', nomPrm: null },
  lieu: 'Ouagadougou', date: '2026-09-05', personnel: [{ poste: 'Chef de chantier', nom: 'DIALLA Abzéta' }], similaires: [], neant: [],
  materiel: [{ description: 'Camion benne 10 m3', quantite: 1, ageEtat: '8 ans · Bon', appartenance: 'En propriété', exige: 'Camion' }],
};

describe('Planning d’exécution', () => {
  it('ordre logique des phases et délai respecté', () => {
    expect(['I-TERRASSEMENT', 'II-BETON ET BETON ARME', 'III-MACONNERIE', 'V-MENUISERIES', 'VII-BADIGON -PEINTURE', 'IX-EQUIPEMENT SCOLAIRE', '0 · Travaux préparatoires'].map(phaseChapitre)).toEqual([1, 2, 3, 5, 6, 7, 0]);
    const t = planifier([{ titre: '0 · Travaux préparatoires', montant: 1e6 }, { titre: 'I · Terrassements', montant: 2e6 }, { titre: 'II · Béton armé', montant: 9e6 },
      { titre: 'V · Menuiserie', montant: 3e6 }, { titre: 'VI · Électricité', montant: 1e6 }, { titre: 'VII · Peinture', montant: 2e6 }], 90);
    expect(t.at(-1)).toMatchObject({ titre: 'Repli du chantier et réception provisoire', fin: 90 });
    expect(t.every((x) => x.debut >= 0 && x.fin <= 90 && x.fin > x.debut)).toBe(true);
    const debut = (n: string) => t.find((x) => x.titre.startsWith(n))!.debut;
    expect(debut('0') < debut('I ·') && debut('I ·') < debut('II') && debut('II') < debut('VII')).toBe(true);
    expect(debut('V ·')).toBe(debut('VI')); // corps d'état secondaires en parallèle
    expect(planifier([], 90)).toEqual([]);
    expect(planifier([{ titre: 'X', montant: 1 }], 0)).toEqual([]);
  });
});

describe('Documents rédigés', () => {
  it('méthodologie : une section par chapitre, personnel, matériel et délai', () => {
    const m = construireMethodologie({ ...d, chapitres: ['I-TERRASSEMENT', 'II-BETON ET BETON ARME'], delaiJours: 90 });
    expect(m.paragraphes.join('\n')).toContain('3.1 I-TERRASSEMENT : décapage');
    expect(m.paragraphes.join('\n')).toContain('3.2 II-BETON ET BETON ARME : béton de propreté');
    expect(m.paragraphes.join('\n')).toContain('Chef de chantier : DIALLA Abzéta');
    expect(m.paragraphes.join('\n')).toContain('Camion benne 10 m3 (1)');
    expect(m.paragraphes.join('\n')).toContain('en 90 jours');
  });
  it('engagement et procuration', () => {
    expect(construireEngagement(d).paragraphes[1]).toContain('SAWADOGO Tongnoma Sonia Karelle, agissant en qualité de Gérante de AGRIDI SARL');
    const p = construireProcuration({ ...d, mandataireNom: 'BENON Philippe', mandataireQualite: 'Directeur technique' });
    expect(p.paragraphes[1]).toBe('donne par la présente pouvoir à BENON Philippe, Directeur technique,');
    expect(p.paragraphes[2]).toContain('(lot 1)');
  });
  it('checklist : documents générés OK, procuration non exigée sans mandataire, planning sans délai à compléter, remplacement par un fichier', () => {
    const base: EtatDonneesDossier = { dateLimite: '2026-12-15', entreprise: { ifu: 'I', adresse: 'A', telephone: 'T', email: 'E', rccm: 'R', qualiteSignataire: 'Gérante', signataireNom: 'S', mandataireNom: null },
      secop: { manquantes: [], expirees: [] }, lignes: { nombre: 3, sansPrix: 0 }, experts: { nombre: 1, sansDiplome: 0, alertesNonIgnorees: 0 }, materiel: { exige: 1, manques: 0, sansJustificatif: 0 },
      references: 1, delaiJours: 90, saisies: [] };
    const st = (e: EtatDonneesDossier, c: string) => evaluerDossier(e).elements.find((x) => x.code === c)!;
    expect(['METHODOLOGIE', 'PLANNING', 'ENGAGEMENT_DEONTOLOGIE'].map((c) => st(base, c).statut)).toEqual(['OK', 'OK', 'OK']);
    expect(st(base, 'PROCURATION').statut).toBe('NON_EXIGEE');
    expect(st({ ...base, entreprise: { ...base.entreprise, mandataireNom: 'BENON' } }, 'PROCURATION').statut).toBe('OK');
    expect(st({ ...base, delaiJours: null }, 'PLANNING').message).toContain('Délai d’exécution');
    expect(st({ ...base, saisies: [{ code: 'METHODOLOGIE', statut: 'JOINTE', nomOrigine: 'methodo.pdf' }] }, 'METHODOLOGIE')).toMatchObject({ statut: 'OK', nomOrigine: 'methodo.pdf', remplacable: true });
    // Projet · d'autres documents générés sont remplaçables (présentation, pro forma…)
    expect(PIECES_DOSSIER.filter((p) => p.remplacable).map((p) => p.code)).toEqual(expect.arrayContaining(['METHODOLOGIE', 'PLANNING', 'PROCURATION', 'ENGAGEMENT_DEONTOLOGIE']));
  });
});
