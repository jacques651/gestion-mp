// Priorités 3 à 10 (retours AGRIDI) · Règles pures : page de garde DAO, filtres, matériel, CV
import { describe, it, expect } from 'vitest';
import { modelePageDeGardeDao } from '@domain/entities';
import { echeance, filtrerSoumissions, typeMarche } from '@domain/rules/filtres-soumissions.rules';
import { ageEtat, remplirTableauMateriel, ressemblance } from '@domain/rules/materiel.rules';
import { alertesDiplomes, decouperPeriode } from '@domain/rules/cv.rules';
import { validerMarcheSimilaire, validerMateriel, type Materiel } from '@domain/entities';

describe('P4 · Modèle de page de garde du DAO', () => {
  it('demande de prix : « RÉPONSE AU DOSSIER DE DEMANDE DE PRIX N°… » et « POUR LES TRAVAUX DE… »', () => {
    expect(modelePageDeGardeDao({ numeroDao: 'DPX N°2026-003/RKLS/PSBT/CBSM/PRCP', objetMarche: 'Travaux de constructions d’infrastructures scolaires' })).toEqual({
      titre: 'RÉPONSE AU DOSSIER DE DEMANDE DE PRIX N°2026-003/RKLS/PSBT/CBSM/PRCP',
      sousTitre: 'POUR LES TRAVAUX DE CONSTRUCTIONS D’INFRASTRUCTURES SCOLAIRES',
    });
    expect(modelePageDeGardeDao({ numeroDao: 'AOO N°2026-042', objetMarche: 'Acquisition de matériel informatique.' }).titre).toBe("RÉPONSE AU DOSSIER D'APPEL D'OFFRES N°2026-042");
    expect(modelePageDeGardeDao({ numeroDao: 'AOO N°2026-042', objetMarche: 'Acquisition de matériel' }).sousTitre).toBe('POUR ACQUISITION DE MATÉRIEL');
  });
});

describe('P5 · Filtres des soumissions', () => {
  const maintenant = new Date('2026-11-28T08:00:00Z');
  const m = [
    { id: 1, statutSoumission: 'BROUILLON', objetMarche: 'Travaux de construction d’un CSPS', dateLimiteDepot: '2026-12-01T09:00:00Z', autoriteContractante: 'Commune de Boussouma' },
    { id: 2, statutSoumission: 'DEPOSE', objetMarche: 'Fourniture de vivres', dateLimiteDepot: '2027-02-01T09:00:00Z', autoriteContractante: 'Commune  de Kaya' },
    { id: 3, statutSoumission: null, objetMarche: 'Prestations de gardiennage', dateLimiteDepot: '2026-10-01T09:00:00Z', autoriteContractante: 'Commune de Kaya' },
  ];
  it('type, échéance et combinaison des filtres', () => {
    expect(m.map((x) => typeMarche(x.objetMarche))).toEqual(['TRAVAUX', 'FOURNITURES', 'SERVICES']);
    expect(m.map((x) => echeance(x.dateLimiteDepot, maintenant))).toEqual(['URGENT', 'A_VENIR', 'DEPASSEE']);
    expect(filtrerSoumissions(m, {}, maintenant)).toHaveLength(3);
    expect(filtrerSoumissions(m, { statut: 'BROUILLON' }, maintenant).map((x) => x.id)).toEqual([1, 3]);
    expect(filtrerSoumissions(m, { autorite: 'commune de kaya' }, maintenant).map((x) => x.id)).toEqual([2, 3]);
    expect(filtrerSoumissions(m, { type: 'TRAVAUX', echeance: 'URGENT' }, maintenant).map((x) => x.id)).toEqual([1]);
  });
});

describe('P8 et P10 · Validation', () => {
  it('marché similaire et matériel', () => {
    expect(validerMarcheSimilaire({ reference: 'M-01', objet: 'École', client: 'Commune', montant: 1000, annee: 2024 }, 2026)).toEqual([]);
    expect(validerMarcheSimilaire({ reference: '', objet: '', client: '', montant: 0, annee: 2030 }, 2026)).toHaveLength(5);
    expect(validerMateriel({ designation: 'Bétonnière', quantite: 1, annee: 2020, appartenance: 'PROPRE' }, 2026)).toEqual([]);
    expect(validerMateriel({ designation: 'x', appartenance: 'AUTRE' as never, quantite: 0 }, 2026)).toHaveLength(2);
  });
});

describe('P10 · Tableau du matériel rempli automatiquement', () => {
  const parc: Materiel[] = [
    { id: 1, designation: 'Camion benne 10 m3 Mercedes', quantite: 2, annee: 2018, etat: 'Bon', appartenance: 'PROPRE', immatriculation: '11 HJ 2233', justificatifs: [] },
    { id: 2, designation: 'Bétonnière 350 L', quantite: 1, annee: null, etat: 'Neuf', appartenance: 'LOCATION', immatriculation: null, justificatifs: [] },
  ];
  it('rapproche par mots communs, signale ce qui manque', () => {
    expect(ressemblance('Camion ben d’une capacité de 8 m3 minimum', 'Camion benne 10 m3')).toBeGreaterThan(0);
    const t = remplirTableauMateriel([{ designation: 'Camion ben d’une capacité de 8 m3 minimum', quantite: 1 }, { designation: 'bétonnière', quantite: 2 }, { designation: 'vibreur', quantite: 1 }], parc, 2026);
    expect(t.map((l) => [l.materiel?.id ?? null, l.manque])).toEqual([[1, false], [2, true], [null, true]]);
    expect(t[0]).toMatchObject({ description: 'Camion benne 10 m3 Mercedes (11 HJ 2233)', ageEtat: '8 ans · Bon', appartenance: 'En propriété' });
    expect(t[2].description).toBe('À compléter');
    expect(ageEtat({ annee: null, etat: 'Bon' })).toBe('Âge non précisé · Bon');
  });
});

describe('P9 · CV : années de diplôme et périodes', () => {
  it('signale les années incohérentes, jamais les années plausibles', () => {
    expect(alertesDiplomes('1990-05-01', [{ annee: '2012', diplome: 'Licence', etablissement: 'UJKZ' }], 2026)).toEqual([]);
    const a = alertesDiplomes('1990-05-01', [{ annee: '1998', diplome: 'BEPC', etablissement: '' }, { annee: '2031', diplome: 'Master', etablissement: '' }, { annee: 'vers 2010 ?', diplome: 'BTS', etablissement: '' }, { annee: '', diplome: 'CAP', etablissement: '' }], 2026);
    expect(a).toHaveLength(3);
    expect(a[0]).toContain('à 8 ans');
    expect(a[1]).toContain('dans le futur');
    expect(a[2]).toContain('illisible');
  });
  it('découpe les périodes en De / À', () => {
    expect(decouperPeriode('2015-2019')).toEqual({ de: '2015', a: '2019' });
    expect(decouperPeriode('Mars 2020 à ce jour')).toEqual({ de: 'Mars 2020', a: 'ce jour' });
    expect(decouperPeriode('2021')).toEqual({ de: '2021', a: '' });
  });
});
