// Étape 3 · Formulaires de l'entreprise : référence du dossier, NÉANT, renseignements, personnel, déclaration de garantie
import { describe, it, expect } from 'vitest';
import { CODES_FORMULAIRES, construireFormulaire, lieuEtDate, lotCourt, referenceDossier, type DonneesFormulaire } from '@domain/utils/formulaires';
import { evaluerDossier, PIECES_DOSSIER } from '@domain/rules/dossier.rules';

const d: DonneesFormulaire = {
  entreprise: { raisonSociale: 'AGRIDI SARL', adresse: '02 BP 5997 Ouagadougou 02', telephone: '76 49 40 40', email: 'agridi.sarl@gmail.com', ifu: '00030478T', rccm: 'BF OUA2010B4298',
    anneeEnregistrement: 2010, categorie: 'Moyenne entreprise', promoteurNom: 'SAWADOGO Tongnoma Sonia Karelle', promoteurSexe: 'Féminin', signataireNom: 'SAWADOGO Tongnoma Sonia Karelle', qualiteSignataire: 'La Gérante' },
  marche: { numeroDao: 'DPX N°2026-003/RKLS/PSBT/CBSM/SG/PRCP', objetMarche: 'Travaux de constructions d’infrastructures scolaires', autoriteContractante: 'Commune de Boussouma', lot: 'Lot 1 : Zanzi', nomPrm: null },
  lieu: 'Ouagadougou', date: '2026-09-05',
  personnel: [{ poste: 'Chef de chantier', nom: 'DIALLA Wendlamita Abzéta Eugénie' }],
  similaires: [], neant: ['LITIGES'],
};

describe('Formulaires de l’entreprise', () => {
  it('référence du dossier, lot et date', () => {
    expect(referenceDossier(d.marche)).toBe('Dossier demande de prix n° : 2026-003/RKLS/PSBT/CBSM/SG/PRCP pour les travaux de constructions d’infrastructures scolaires (lot 1).');
    expect(lotCourt('Lot 2: Forgui')).toBe('lot 2');
    expect(lieuEtDate('Ouagadougou', '2026-09-05')).toBe('Ouagadougou, le 5 septembre 2026');
  });
  it('NÉANT déclaré : tableau rempli « NÉANT » sur une ligne ; sinon lignes vides à remplir', () => {
    expect(construireFormulaire('LITIGES', d).tableau).toMatchObject({ neant: true, lignes: [['NÉANT', 'NÉANT', 'NÉANT']] });
    expect(construireFormulaire('PLAN_CHARGE', d).tableau!.lignes).toHaveLength(2);
    expect(construireFormulaire('MARCHES_SIMILAIRES', d).tableau!.lignes[0][1]).toBe('NÉANT');
  });
  it('renseignements, personnel, déclaration de garantie et qualification', () => {
    const r = construireFormulaire('RENSEIGNEMENTS', d).tableau!.lignes;
    // DAO type · ELI-1.1 (9 rubriques du modèle), PER-1 (équipes), déclaration adressée à l'Autorité contractante
    expect(r.map((l) => l[0].split('.')[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(r.map((l) => l[1])).toEqual(expect.arrayContaining(['AGRIDI SARL', 'Burkina Faso', '2010', 'Moyenne entreprise']));
    expect(r[4][1]).toContain('IFU 00030478T');
    expect(r[7][1]).toContain('Nom et prénom du directeur : SAWADOGO Tongnoma Sonia Karelle');
    expect(construireFormulaire('PERSONNEL', d).tableau!.lignes[0]).toEqual(['1', 'Chef de chantier', 'DIALLA Wendlamita Abzéta Eugénie']);
    expect(construireFormulaire('PLAN_CHARGE', d).tableau!.entetes).toHaveLength(10);
    expect(construireFormulaire('DECLARATION_GARANTIE', d).paragraphes[0]).toContain('Personne Responsable de la Commande Publique de la Commune de Boussouma');
    expect(construireFormulaire('QUALIFICATION', d).paragraphes).toHaveLength(4);
    expect(CODES_FORMULAIRES.every((c) => construireFormulaire(c, d).titre)).toBe(true);
  });
  it('checklist : année d’enregistrement et signataire exigés pour les renseignements (si suivis)', () => {
    const base = { dateLimite: '2026-12-15', secop: { manquantes: [], expirees: [] }, lignes: { nombre: 1, sansPrix: 0 }, experts: { nombre: 1, sansDiplome: 0, alertesNonIgnorees: 0 },
      materiel: { exige: 1, manques: 0, sansJustificatif: 0 }, references: 1, saisies: PIECES_DOSSIER.map((p) => ({ code: p.code, statut: 'JOINTE' as const })) };
    const ent = { ifu: 'I', adresse: 'A', telephone: 'T', email: 'E', rccm: 'R', qualiteSignataire: 'Gérante' };
    const r = evaluerDossier({ ...base, entreprise: { ...ent, anneeEnregistrement: null, signataireNom: null } }).elements.find((x) => x.code === 'FORM_RENSEIGNEMENTS')!;
    expect(r.message).toContain('année d’enregistrement, nom du signataire');
    expect(evaluerDossier({ ...base, entreprise: ent }).elements.find((x) => x.code === 'FORM_RENSEIGNEMENTS')!.statut).toBe('OK');
  });
});
