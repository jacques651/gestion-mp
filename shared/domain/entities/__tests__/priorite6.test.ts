// Partie 6 et 10 · Règles des experts (CV) et de la page de garde
import { describe, it, expect } from 'vitest';
import { pageDeGardeParDefaut, validerExpert, validerPageDeGarde } from '@domain/entities';

describe('validerExpert', () => {
  it('nom et poste obligatoires, formats contrôlés', () => {
    expect(validerExpert({ nomComplet: 'Awa OUEDRAOGO', postePropose: 'Chef de mission', anneesExperience: 12 })).toEqual([]);
    expect(validerExpert({ nomComplet: ' ', postePropose: '' })).toEqual(['nom obligatoire', 'poste proposé obligatoire']);
    expect(validerExpert({ nomComplet: 'A', postePropose: 'B', email: 'faux', dateNaissance: '12/03/1980', anneesExperience: 99 }))
      .toEqual(['date de naissance AAAA-MM-JJ', 'email invalide', "années d'expérience entre 0 et 60"]);
  });
});

describe('Page de garde', () => {
  it('valeurs par défaut tirées du marché', () => {
    expect(pageDeGardeParDefaut({ id: 3, numeroDao: 'DPX N°2026-015 ', objetMarche: 'Travaux de\nconstruction  d’un dispensaire' })).toEqual({
      marcheId: 3, titre: "Réponse au Dossier d'Appel d'Offres DPX N°2026-015", sousTitre: 'Travaux de construction d’un dispensaire', avecLogo: true,
    });
  });
  it('titre obligatoire et longueurs bornées', () => {
    expect(validerPageDeGarde({ titre: 'Réponse au Dossier de Demande de Prix', sousTitre: '' })).toEqual([]);
    expect(validerPageDeGarde({ titre: '', sousTitre: 'x'.repeat(601) })).toEqual(['titre obligatoire', 'sous-titre (600 caractères maximum)']);
  });
});
