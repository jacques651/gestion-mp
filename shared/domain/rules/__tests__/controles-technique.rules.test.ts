// Lot 6 · Contrôles de l'offre technique : messages explicites, fiches techniques, postes, « passer outre »
import { describe, expect, it } from 'vitest';
import { evaluerDossier, type EtatDonneesDossier } from '@domain/rules/dossier.rules';

const base: EtatDonneesDossier = { dateLimite: '2026-12-15', entreprise: { ifu: 'I', adresse: 'A', telephone: 'T', email: 'E', rccm: 'R', qualiteSignataire: 'G' },
  secop: { manquantes: ['ASF'], expirees: [] }, lignes: { nombre: 1, sansPrix: 0 }, experts: { nombre: 2, sansDiplome: 0, alertesNonIgnorees: 0 },
  materiel: { exige: 2, manques: 1, sansJustificatif: 1, manquesNoms: ['Bétonnière 350 L'], sansJustificatifNoms: ['Camion benne'] }, references: 1, delaiJours: 30, saisies: [],
  contexte: { procedure: 'DPX', nature: 'FOURNITURES', groupement: false },
  fiches: { articles: 3, sansFiche: ['Climatiseur 12 000 BTU', 'Réfrigérateur'] },
  postes: { nombre: 2, nonPourvus: ['Chef de chantier'], sansDiplome: ['OUEDRAOGO Paul (Conducteur des travaux)'] } };
const el = (e: EtatDonneesDossier, code: string) => evaluerDossier(e).elements.find((x) => x.code === code)!;

describe('Contrôles de l’offre technique', () => {
  it('nomme précisément ce qui manque', () => {
    expect(el(base, 'SECOP_ASF').message).toContain('Il manque : Attestation de situation fiscale (ASF)');
    expect(el(base, 'FICHES_TECHNIQUES').message).toBe('Fiche technique manquante pour : Climatiseur 12 000 BTU, Réfrigérateur.');
    expect(el(base, 'PERSONNEL').message).toBe('Poste non pourvu : Chef de chantier.');
    expect(el(base, 'DIPLOMES').message).toContain('OUEDRAOGO Paul (Conducteur des travaux)');
    const trav = { ...base, contexte: { procedure: 'AO' as const, nature: 'TRAVAUX' as const, groupement: false } };
    expect(el(trav, 'MATERIEL').message).toBe('Matériel non couvert par votre parc : Bétonnière 350 L.');
    expect(el(trav, 'MATERIEL_JUSTIFICATIFS').message).toContain('Camion benne');
    expect(el({ ...base, fiches: { articles: 0, sansFiche: [] } }, 'FICHES_TECHNIQUES').message).toContain('liste des fournitures');
  });
  it('« passer outre » : pièce acceptée, avertissement et motif conservés', () => {
    const e = { ...base, saisies: [{ code: 'SECOP_ASF', statut: 'DEROGATION' as const, motif: 'ASF en cours de délivrance' }] };
    const c = evaluerDossier(e);
    const asf = c.elements.find((x) => x.code === 'SECOP_ASF')!;
    expect(asf.statut).toBe('DEROGATION');
    expect(asf.message).toBe('Passé outre : Il manque : Attestation de situation fiscale (ASF) (à ajouter dans le Dossier administratif SECOP). Motif : ASF en cours de délivrance');
    expect(c.derogations).toBe(1);
    expect(c.aCompleter).toBe(evaluerDossier(base).aCompleter - 1);
  });
});
