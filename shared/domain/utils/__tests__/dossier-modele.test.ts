// Dossier modèle (BADINI) : pièces du personnel et du matériel, textes types
import { describe, it, expect } from 'vitest';
import { anneeEntree, construireAttestationTravail, construireDeclarationPersonnel, construireDisponibilite, construireMiseADisposition, referenceLongue } from '@domain/utils/pieces-personnel';
import { construireTexteType, lireTextesTypes, TEXTES_DEFAUT } from '@domain/utils/textes-types';
import type { DonneesFormulaire } from '@domain/utils/formulaires';

const d: DonneesFormulaire = {
  entreprise: { raisonSociale: 'AGRIDI SARL', adresse: '02 BP 5997 Ouagadougou 02', telephone: '78 80 11 61', email: null, ifu: '1', rccm: 'R', signataireNom: 'SAWADOGO Tongnoma Sonia Karelle', qualiteSignataire: 'La Gérante' },
  marche: { numeroDao: 'DPX N°2026-004/RKLS/PBAM/CKGS/PRCP', objetMarche: 'Travaux de construction d’un bâtiment administratif', autoriteContractante: 'Commune de Kongoussi', lot: 'Lot 1 : bâtiment', nomPrm: null },
  lieu: 'Ouagadougou', date: '2026-09-02', personnel: [], similaires: [], neant: [],
};
const x = { nomComplet: 'MAIGA Abdoul Aziz', postePropose: 'Directeur des travaux', experiences: [{ periode: '2020 - ce jour', employeur: 'AGRIDI', poste: 'Directeur des travaux' }, { periode: '2012-2019', employeur: 'SOGEA' }] };

describe('Pièces du personnel', () => {
  it('attestation de travail : gérant, expert, poste, année d’entrée chez l’entreprise', () => {
    const f = construireAttestationTravail(d, x);
    expect(f.titre).toBe('ATTESTATION DE TRAVAIL');
    expect(f.paragraphes[0]).toBe('Je soussigné(e), SAWADOGO Tongnoma Sonia Karelle, Gérante de l’entreprise AGRIDI SARL, atteste avoir employé MAIGA Abdoul Aziz au sein de mon entreprise en qualité de directeur des travaux pour la période allant de 2020 à nos jours.');
    expect(anneeEntree({ ...x, experiences: [] }, 'AGRIDI SARL')).toBe('[année]');
  });
  it('déclaration (sans bloc de signature) et disponibilité (signée par l’expert, avec le lot)', () => {
    const dec = construireDeclarationPersonnel(d, x);
    expect(dec.signataire).toBe(false);
    expect(dec.paragraphes).toContain('Nom du personnel clé : MAIGA Abdoul Aziz');
    const disp = construireDisponibilite(d, x);
    expect(disp.signataire).toEqual({ qualite: 'Signature', nom: 'MAIGA Abdoul Aziz' });
    expect(disp.paragraphes).toContain('# LOT : 01');
    expect(disp.paragraphes.join(' ')).toContain('disponible comme directeur des travaux pour les travaux de construction d’un bâtiment administratif');
  });
  it('mise à disposition : signée par le propriétaire, genre, marque, immatriculation', () => {
    const f = construireMiseADisposition(d, { designation: 'Camion citerne à eau', immatriculation: '11 MH 1176', marque: 'Renault', proprietaireNom: 'OUEDRAOGO Boukary', proprietaireQualite: 'commerçant, Cél. : 76 20 12 30' });
    expect(f.signataire).toEqual({ qualite: 'Le Propriétaire', nom: 'OUEDRAOGO Boukary' });
    expect(f.paragraphes[0]).toContain('à la disposition de l’entreprise AGRIDI SARL');
    expect(f.paragraphes[0]).toContain('dossier de demande de prix n°2026-004/RKLS/PBAM/CKGS/PRCP pour les travaux');
    expect(f.paragraphes).toEqual(expect.arrayContaining(['# GENRE : CAMION CITERNE À EAU', '# MARQUE : RENAULT', '# IMMATRICULATION : 11 MH 1176']));
    expect(construireMiseADisposition(d, { designation: 'Bétonnière', immatriculation: null }).paragraphes[0]).toContain('[nom du propriétaire]');
    expect(referenceLongue(d)).toMatch(/^dossier de demande de prix/);
  });
});

describe('Textes types', () => {
  it('défauts complétés, objet et chapitres remplacés, lot rappelé', () => {
    const t = lireTextesTypes(JSON.stringify({ ESSS: 'Texte perso' }));
    expect(t.ESSS).toBe('Texte perso');
    expect(t.METHODE).toBe(TEXTES_DEFAUT.METHODE);
    expect(lireTextesTypes('{cassé').ORGANISATION).toBe(TEXTES_DEFAUT.ORGANISATION);
    const f = construireTexteType('METHODE', t.METHODE, d, ['Terrassements', 'Gros œuvre']);
    expect(f.titre).toBe('MÉTHODE DE RÉALISATION');
    expect(f.paragraphes[0]).toBe('# LOT 1');
    expect(f.paragraphes.join('\n')).toContain('pour objet les travaux de construction d’un bâtiment administratif, tel que défini');
    expect(f.paragraphes).toEqual(expect.arrayContaining(['- TERRASSEMENTS', '- GROS ŒUVRE']));
    expect(f.paragraphes.join('\n')).not.toMatch(/Kongoussi|Centre-Nord|\{/);
  });
});

describe('Renseignements sur les qualifications (dossier modèle)', () => {
  it('emploi en cours et sous-traitance : NÉANT ; banques : comptes de la fiche', async () => {
    const { construireFormulaire } = await import('@domain/utils/formulaires');
    const { codeRubrique } = await import('@domain/utils/modeles-dao');
    expect(construireFormulaire('EMPLOI_EN_COURS', d).tableau?.neant).toBe(true);
    expect(construireFormulaire('SOUS_TRAITANCE', d).tableau?.lignes).toEqual([['NÉANT']]);
    const b = construireFormulaire('BANQUES', { ...d, entreprise: { ...d.entreprise, comptesBancaires: 'ORABANK 06337230201-10\nIB BANK 02808500190', banqueCaution: 'Coris Bank' } });
    expect(b.tableau?.lignes).toEqual([['1', 'ORABANK 06337230201-10'], ['2', 'IB BANK 02808500190']]);
    expect(b.suite).toEqual(['Banque émettrice des cautions : Coris Bank.']);
    expect(codeRubrique('EMPLOI DU PERSONNEL ET DU MATÉRIEL POUR LES MARCHÉS EN COURS D’EXÉCUTION')).toBe('EMPLOI_EN_COURS');
  });
});
