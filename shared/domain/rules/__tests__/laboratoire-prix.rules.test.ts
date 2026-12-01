// Lot 7 · Laboratoire de prix : calcul du prix de revient, de la marge et du prix final
import { describe, expect, it } from 'vitest';
import { TAUX_DEFAUT, calculerPrixLigne, categorieProposee, validerEntreePrix, validerTaux } from '@domain/rules/laboratoire-prix.rules';

const groupes = TAUX_DEFAUT.find((t) => t.code === 'GROUPES')!;

describe('Laboratoire de prix', () => {
  it('calcule transport, droits et taxes sur la valeur rendue, prix de revient et prix de vente', () => {
    // Achat 10 000 000 ; transport 10 % = 1 000 000 ; valeur rendue 11 000 000
    // DD 10 % = 1 100 000 ; RS 1 % = 110 000 ; PCS 1 % = 110 000 ; PC 0,5 % = 55 000 ; transit 2 % = 220 000
    const c = calculerPrixLigne({ categorie: 'GROUPES', prixAchat: 10_000_000, autresFrais: 250_000, margePct: 15, prixRetenu: null }, groupes);
    expect(c).toMatchObject({ transport: 1_000_000, valeurRendue: 11_000_000, droitDouane: 1_100_000, redevanceStat: 110_000, pcs: 110_000, pc: 55_000, transit: 220_000, taxes: 1_595_000 });
    expect(c.prixRevient).toBe(12_845_000);
    expect(c.marge).toBe(1_926_750);
    expect(c.prixVente).toBe(14_771_750);
    expect(c.prixFinal).toBe(14_771_750);
  });
  it('le prix retenu remplace le prix de vente et donne la marge réelle', () => {
    const local = TAUX_DEFAUT.find((t) => t.code === 'LOCAL')!;
    const c = calculerPrixLigne({ categorie: 'LOCAL', prixAchat: 10_000, autresFrais: 0, margePct: 18, prixRetenu: 13_000 }, local);
    expect(c.prixRevient).toBe(10_300);
    expect(c.prixVente).toBe(12_154);
    expect(c.prixFinal).toBe(13_000);
    expect(c.margeReellePct).toBe(26.2);
  });
  it('propose une catégorie et contrôle les saisies', () => {
    expect(categorieProposee('Groupe électrogène 100 KVA insonorisé')).toBe('GROUPES');
    expect(categorieProposee('Kit solaire 3 kWc')).toBe('SOLAIRE');
    expect(categorieProposee('Ordinateur portable Core i7')).toBe('INFORMATIQUE');
    expect(categorieProposee('Sable fin')).toBe('LOCAL');
    expect(validerEntreePrix({ categorie: 'LOCAL', prixAchat: -1, autresFrais: 0, margePct: 10, prixRetenu: null })).toHaveLength(1);
    expect(validerTaux({ ...groupes, droitDouanePct: -5 })).toHaveLength(1);
  });
});
