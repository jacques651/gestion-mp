// Projet · type de procédure, nature du marché et pièces exigées
import { describe, expect, it } from 'vitest';
import { detecterProcedure, libelleProcedure, natureEffective, pieceExigee } from '@domain/rules/procedure.rules';
import { evaluerDossier, type EtatDonneesDossier } from '@domain/rules/dossier.rules';
import { construireListeFournitures, construireProforma } from '@domain/utils/documents-projet';

describe('Type de procédure', () => {
  it('se déduit du numéro ou de l’objet du DAO', () => {
    expect(detecterProcedure('DPX N°2026-003/RKLS')).toBe('DPX');
    expect(detecterProcedure('Avis de manifestation d’intérêt N°12')).toBe('AMI');
    expect(detecterProcedure('AAO N°2026-01/MS')).toBe('AO');
    expect(detecterProcedure('Consultation restreinte pour le gardiennage')).toBe('CR');
    expect(detecterProcedure('Marché N°42')).toBeNull();
    expect(libelleProcedure('AUTRE', 'Entente directe')).toBe('Entente directe');
    expect(natureEffective(null, 'Fourniture de vivres')).toBe('FOURNITURES');
    expect(natureEffective('SERVICES', 'Fourniture de vivres')).toBe('SERVICES');
  });
  it('fixe les pièces exigées : AMI sans offre financière, fournitures sans méthodologie, accord si groupement', () => {
    const ami = { procedure: 'AMI' as const, nature: 'SERVICES' as const, groupement: false };
    expect(['DQE', 'BPU', 'GARANTIE', 'PROFORMA'].map((c) => pieceExigee(c, ami))).toEqual([false, false, false, false]);
    expect(pieceExigee('PRESENTATION', ami)).toBe(true);
    const fourn = { procedure: 'DPX' as const, nature: 'FOURNITURES' as const, groupement: false };
    expect(['FICHES_TECHNIQUES', 'PROFORMA', 'LISTE_FOURNITURES', 'METHODOLOGIE', 'MATERIEL'].map((c) => pieceExigee(c, fourn))).toEqual([true, true, true, false, false]);
    const trav = { procedure: 'AO' as const, nature: 'TRAVAUX' as const, groupement: true };
    expect(['FICHES_TECHNIQUES', 'METHODOLOGIE', 'ACCORD_GROUPEMENT'].map((c) => pieceExigee(c, trav))).toEqual([false, true, true]);
  });
  it('la checklist marque « non exigée » les pièces hors du type de projet', () => {
    const e: EtatDonneesDossier = { dateLimite: '2026-12-15', entreprise: { ifu: 'I', adresse: 'A', telephone: 'T', email: 'E', rccm: 'R', qualiteSignataire: 'G' },
      secop: { manquantes: [], expirees: [] }, lignes: { nombre: 1, sansPrix: 0 }, experts: { nombre: 1, sansDiplome: 0, alertesNonIgnorees: 0 },
      materiel: { exige: 1, manques: 0, sansJustificatif: 0 }, references: 1, delaiJours: null, saisies: [], contexte: { procedure: 'DPX', nature: 'FOURNITURES', groupement: false } };
    const c = evaluerDossier(e);
    const st = (code: string) => c.elements.find((x) => x.code === code)!;
    expect(st('METHODOLOGIE').statut).toBe('NON_EXIGEE');
    expect(st('FICHES_TECHNIQUES').statut).toBe('A_COMPLETER');
    expect(st('LISTE_FOURNITURES').message).toContain('Délai de livraison');
  });
});

describe('Documents du projet', () => {
  const d = { entreprise: { raisonSociale: 'AGRIDI SARL', adresse: null, telephone: null, email: null, ifu: null, rccm: null, qualiteSignataire: null },
    marche: { numeroDao: 'DPX N°1', objetMarche: 'Fourniture de vivres', autoriteContractante: 'Commune de Kaya', lot: null, nomPrm: null },
    lieu: 'Ouagadougou', date: '2026-11-30', personnel: [], similaires: [], neant: [] };
  const lignes = [{ numItem: '1', designation: 'Riz', unite: 'Sac', quantite: 10, prixUnitaireHT: 20000, totalHT: 200000, alerteMercuriale: 'CONFORME' as const }];
  it('pro forma : totaux HT, TVA, TTC et arrêté en lettres', () => {
    const f = construireProforma(d, lignes, { totalHT: 200000, tva: 36000, totalTTC: 236000 }, '1/2026');
    expect(f.tableau!.lignes.at(-1)).toEqual(['', 'TOTAL TTC', '', '', '', '236 000']);
    expect(f.suite![0]).toMatch(/deux cent trente-six mille/i);
  });
  it('liste des fournitures : délai de livraison par article', () => {
    expect(construireListeFournitures(d, lignes, 30).tableau!.lignes[0].at(-1)).toBe('J + 30');
    expect(construireListeFournitures(d, lignes, null).paragraphes[0]).toContain('[délai à préciser]');
  });
});
