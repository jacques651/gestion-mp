// Références classées par domaine et complétude de la fiche entreprise
import { describe, expect, it } from 'vitest';
import { classerDomaine, grouperParDomaine, trierPourMarche } from '@domain/rules/domaines.rules';
import { completudeFiche } from '@domain/rules/fiche-entreprise.rules';

describe('Classement des références par domaine', () => {
  it('déduit le domaine de l’objet', () => {
    expect(classerDomaine('Fourniture et installation d’un groupe électrogène de 100 KVA')).toBe('GROUPES_ELECTROGENES');
    expect(classerDomaine('Acquisition de kits solaires pour les CSPS')).toBe('SOLAIRE');
    expect(classerDomaine('Construction de trois salles de classe à Pissila')).toBe('BATIMENT');
    expect(classerDomaine('Réalisation de deux forages positifs')).toBe('HYDRAULIQUE');
    expect(classerDomaine('Fourniture de matériel informatique et d’onduleurs')).toBe('INFORMATIQUE');
    expect(classerDomaine('Fourniture de bureau au profit de la mairie')).toBe('FOURNITURES_BUREAU');
    expect(classerDomaine('Fourniture de vivres aux cantines scolaires')).toBe('VIVRES');
    expect(classerDomaine('Prestation diverse')).toBe('AUTRE');
  });
  it('regroupe par domaine et met en tête les références du domaine du marché', () => {
    const refs = [{ id: 1, domaine: 'BATIMENT' }, { id: 2, domaine: 'SOLAIRE' }, { id: 3, domaine: 'AUTRE' }, { id: 4, domaine: 'SOLAIRE' }];
    expect(grouperParDomaine(refs).map((g) => [g.code, g.references.length])).toEqual([['SOLAIRE', 2], ['BATIMENT', 1], ['AUTRE', 1]]);
    expect(trierPourMarche(refs, 'Électrification solaire du CSPS de Kaya').map((r) => r.id)).toEqual([2, 4, 1, 3]);
  });
});

describe('Fiche entreprise', () => {
  it('calcule la complétude et liste les informations obligatoires manquantes', () => {
    expect(completudeFiche(null).complete).toBe(false);
    const c = completudeFiche({ raisonSociale: 'AGRIDI', ifu: '00012345X', rccm: 'BF-OUA', formeJuridique: 'SARL', anneeEnregistrement: 2015, adresse: 'Ouaga', telephone: '70', email: 'a@b.bf', signataireNom: 'S', qualiteSignataire: 'Gérant', comptesBancaires: 'Coris' });
    expect(c.manquants).toEqual(['Domaines d’activité']);
    expect(c.pourcentage).toBe(92);
    expect(completudeFiche({ ...{ raisonSociale: 'A', ifu: 'I', rccm: 'R', formeJuridique: 'SARL', anneeEnregistrement: 2015, adresse: 'O', telephone: '7', email: 'a@b.bf', signataireNom: 'S', qualiteSignataire: 'G', comptesBancaires: 'C' }, domainesActivite: 'Énergie solaire' }).complete).toBe(true);
  });
});
