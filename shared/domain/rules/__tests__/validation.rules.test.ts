// Lot 4 · Règles du circuit de validation : personnes distinctes, cycle en cours
import { describe, expect, it } from 'vitest';
import { cycleCourant, droitsValidation, type EtapeHistorique } from '@domain/rules/validation.rules';

const h = (utilisateurId: number, decision: EtapeHistorique['decision'], niveau = 0): EtapeHistorique => ({ niveau, utilisateurId, nom: null, decision, commentaire: null, creeLe: '' });

describe('Circuit de validation', () => {
  it('sans circuit (moins de 2 niveaux) : rien n’est possible, la raison est donnée', () => {
    expect(droitsValidation({ etat: 'MONTAGE', niveau: 0, niveaux: 0, utilisateurId: 1, validateursNiveau: [], cycle: [] }).raison).toContain('non configuré');
  });
  it('une même personne ne valide pas deux fois, ni un dossier qu’elle a soumis', () => {
    const cycle = cycleCourant([h(1, 'SOUMIS'), h(2, 'VALIDE', 1)]);
    // 2 est aussi validateur du niveau 2 : il ne peut pas valider à nouveau, mais peut renvoyer
    expect(droitsValidation({ etat: 'EN_VALIDATION', niveau: 2, niveaux: 2, utilisateurId: 2, validateursNiveau: [2, 3], cycle })).toMatchObject({ peutValider: false, peutRenvoyer: true });
    expect(droitsValidation({ etat: 'EN_VALIDATION', niveau: 2, niveaux: 2, utilisateurId: 3, validateursNiveau: [2, 3], cycle })).toMatchObject({ peutValider: true });
    expect(droitsValidation({ etat: 'EN_VALIDATION', niveau: 1, niveaux: 2, utilisateurId: 1, validateursNiveau: [1, 2], cycle: cycleCourant([h(1, 'SOUMIS')]) }).peutValider).toBe(false);
  });
  it('un renvoi ouvre un nouveau cycle à la soumission suivante', () => {
    expect(cycleCourant([h(1, 'SOUMIS'), h(2, 'VALIDE', 1), h(3, 'RENVOYE', 2), h(1, 'SOUMIS')])).toEqual([h(1, 'SOUMIS')]);
  });
});
