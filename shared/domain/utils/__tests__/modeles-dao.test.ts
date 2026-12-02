// Conformité au DAO : modèle de CV, rubriques, ordre des pièces, réordonnancement
import { describe, it, expect } from 'vitest';
import { codeRubrique, extraireModeleCv, extraireOrdreDao, proposerValeurCv, reordonnerSelonDao } from '@domain/utils/modeles-dao';
import { champsModele } from '@domain/utils/lettre-modele-dao';

const DAO = `Sommaire
Curriculum vitae du personnel ........ 45
Section II. Données particulières
IC 11.1 L'offre technique comprendra :
a) la quittance d'achat du dossier ;
b) la garantie de soumission ;
c) le certificat de visite de site ;
d) la lettre d'engagement et de déontologie ;
e) les pièces administratives ;
f) le planning d'exécution ;
L'offre financière comprendra :
a) la lettre de soumission ;
b) le bordereau des prix unitaires ;
c) le devis quantitatif et estimatif ;
Section IV. Formulaires
Curriculum vitae (CV) du personnel proposé
Poste proposé : [Insérer le poste]
Nom de l'expert : [Insérer le nom complet]
Date de naissance : [Insérer la date de naissance]
Nationalité : [Insérer la nationalité]
Formation : [Indiquer les diplômes obtenus]
Expérience professionnelle : [Indiquer les emplois occupés]
Je, soussigné, certifie que les renseignements ci-dessus sont exacts.
[Signature de l'expert] Date : [Insérer la date]
Formulaire MAT : matériel proposé
[Insérer le matériel]`;

describe('Modèle de CV du DAO', () => {
  it('extrait le modèle (sommaire ignoré), arrêt au formulaire suivant ; champs entre crochets seulement', () => {
    const m = extraireModeleCv(DAO)!;
    expect(m.startsWith('Curriculum vitae (CV) du personnel proposé')).toBe(true);
    expect(m).not.toContain('matériel proposé');
    expect(champsModele(m)).toEqual(['Insérer le poste', 'Insérer le nom complet', 'Insérer la date de naissance', 'Insérer la nationalité',
      'Indiquer les diplômes obtenus', 'Indiquer les emplois occupés', "Signature de l'expert", 'Insérer la date']);
  });
  it('pré-remplissage depuis la fiche de l’expert', () => {
    const d = { nomComplet: 'OUEDRAOGO Paul', postePropose: 'Conducteur des travaux', dateNaissance: '1985-03-02', nationalite: 'Burkinabè', telephone: null, email: null,
      anneesExperience: 12, langues: 'Français', raisonSociale: 'AGRIDI', date: '2026-12-01', autorite: 'Commune', objet: 'Travaux',
      diplomes: [{ annee: '2008', diplome: 'Ingénieur GC', etablissement: '2iE' }], experiences: [{ periode: '2010-2020', employeur: 'SOGEA', poste: 'Chef de chantier' }], references: '' };
    expect(proposerValeurCv('Insérer le poste', d)).toBe('Conducteur des travaux');
    expect(proposerValeurCv('Insérer le nom complet', d)).toBe('OUEDRAOGO Paul');
    expect(proposerValeurCv('Insérer la date de naissance', d)).toBe('2 mars 1985');
    expect(proposerValeurCv('Indiquer les diplômes obtenus', d)).toContain('Ingénieur GC');
    expect(proposerValeurCv('Indiquer les emplois occupés', d)).toContain('SOGEA');
    expect(proposerValeurCv("Signature de l'expert", d)).toBe('');
  });
  it('sans modèle à crochets : null', () => expect(extraireModeleCv('Curriculum vitae\nNom : ....')).toBeNull());
});

describe('Ordre des pièces du DAO', () => {
  it('rubriques des titres de sections', () => {
    expect(codeRubrique('FORMULAIRE DE DÉCLARATION DE GARANTIE DE SOUMISSION')).toBe('DECLARATION_GARANTIE');
    expect(codeRubrique('GARANTIE DE SOUMISSION (lot 1)')).toBe('GARANTIE');
    expect(codeRubrique('BORDEREAU DES PRIX / DEVIS ESTIMATIF')).toBe('BPU');
    expect(codeRubrique('FICHE DE PROVENANCE DES MATÉRIAUX')).toBe('PROVENANCE_MATERIAUX');
    expect(codeRubrique('Introduction')).toBeNull();
  });
  it('lit les listes de l’offre technique et de l’offre financière', () => {
    const o = extraireOrdreDao(DAO);
    expect(o.technique).toEqual(['RECU_ACHAT', 'GARANTIE', 'CERTIFICAT_VISITE', 'ENGAGEMENT_DEONTOLOGIE', 'PIECES_ADMINISTRATIVES', 'PLANNING']);
    expect(o.financiere).toEqual(['LETTRE_SOUMISSION', 'BPU', 'DQE']);
  });
  it('réordonne les rubriques reconnues, les autres gardent leur place', () => {
    const s = ['DQE', 'Annexe libre', 'BORDEREAU DES PRIX UNITAIRES', 'LETTRE DE SOUMISSION'];
    expect(reordonnerSelonDao(s, (x) => x, ['LETTRE_SOUMISSION', 'BPU', 'DQE'])).toEqual(['LETTRE DE SOUMISSION', 'Annexe libre', 'BORDEREAU DES PRIX UNITAIRES', 'DQE']);
    expect(reordonnerSelonDao(s, (x) => x, [])).toEqual(s);
  });
});

describe('DAO type DGCMEF (IC 9.1)', () => {
  it('habilitation, proposition technique dépliée, BPU puis devis, formulaires facultatifs', () => {
    const t = `L’offre technique comprendra :
la garantie de soumission ou la déclaration de soumission établie suivant les modèle fournis ;
l’habilitation du signataire de l’offre à engager le soumissionnaire, conformément aux IC, s’il y a lieu ;
le Formulaire de qualification établissant que le Candidat est qualifié ;
la proposition technique, conformément la clause 10.1 des IC ;
une attestation de situation fiscale ;
L’offre financière comprendra :
La lettre de soumission, datée et signée par la personne habilitée ;
le bordereau des prix unitaires et le devis estimatif dans le cas d’un marché à prix unitaires, dûment rempli(s), daté(s) et signé(s) ;
Formulaires de proposition technique
Personnel affecté aux Travaux
Matériel affecté aux Travaux
Méthode de réalisation
Programme/Calendrier de Mobilisation
Autres
Formulaire MTC`;
    const o = extraireOrdreDao(t);
    expect(o.technique).toEqual(['GARANTIE', 'PROCURATION', 'QUALIFICATION', 'PERSONNEL', 'MATERIEL', 'METHODOLOGIE', 'MOBILISATION', 'PIECES_ADMINISTRATIVES']);
    expect(o.financiere).toEqual(['LETTRE_SOUMISSION', 'BPU', 'DQE']);
    expect(o.mentions).toEqual([]);
    expect(extraireOrdreDao(`${t}\nRenseignements sur les litiges en cours impliquant le soumissionnaire`).mentions).toEqual(['LITIGES']);
  });
});
