// Partie 5 · Préparation partagée de la lettre : l'aperçu à l'écran et le PDF reçoivent exactement les mêmes données
import { describe, it, expect } from 'vitest';
import { construireLettrePartie5, montantsLettre, preparerLettrePartie5 } from '@domain/utils/lettrePartie5';

const entreprise = { raisonSociale: 'BURKINA TECH SARL', adresse: '01 BP 100 Ouagadougou', telephone: '70 00 00 00', email: 'contact@bt.bf',
  ifu: '00012345A', banqueCaution: 'Coris Bank', qualiteSignataire: 'Gérant', regimeImposition: 'RNI' };
const marche = { numeroDao: 'AOO N°2026-042', autoriteContractante: 'Ministère de la Santé', objetMarche: 'Fournitures de bureau',
  nomPrm: 'M. TRAORE', dateLimiteDepot: '2026-12-15T09:00:00.000Z', montantCautionExige: 400000 };

describe('montantsLettre', () => {
  it('RNI : TVA 18 % ; CSI ou financement extérieur : pas de TVA', () => {
    expect(montantsLettre([500000, 499999.6], 'RNI', false)).toEqual({ totalHT: 1000000, tva: 180000, totalTTC: 1180000 });
    expect(montantsLettre([1000000], 'CSI', false).tva).toBe(0);
    expect(montantsLettre([1000000], 'RNI', true).tva).toBe(0);
  });
});

describe('preparerLettrePartie5', () => {
  it('reprend la fiche et le marché, valeurs par défaut 90 jours et Ouagadougou', () => {
    const d = preparerLettrePartie5(entreprise, marche, [1000000], {}, 'Jacques KORGO');
    expect(d).toMatchObject({ signataireNom: 'Jacques KORGO', validiteJours: 90, lieu: 'Ouagadougou', totalTTC: 1180000 });
    expect(d.marche).toMatchObject({ dateDepot: '2026-12-15', montantCaution: 400000 });
    const l = construireLettrePartie5(d);
    expect(l.points[3]).toContain('pour une période de 90 jours');
    expect(l.signature[1]).toBe('Jacques KORGO, Gérant');
  });
  it('les champs saisis remplacent les valeurs par défaut', () => {
    const l = construireLettrePartie5(preparerLettrePartie5(entreprise, marche, [1000000],
      { validiteJours: 120, lieu: 'Bobo-Dioulasso', signataireNom: 'Awa OUEDRAOGO', qualiteSignataire: 'Directrice Générale', estFinancementExterieur: true }, 'Jacques KORGO'));
    expect(l.points[3]).toContain('pour une période de 120 jours');
    expect(l.faitA).toBe('Fait à Bobo-Dioulasso, le 15 décembre 2026');
    expect(l.signature[1]).toBe('Awa OUEDRAOGO, Directrice Générale');
    expect(l.points[1]).toContain('1 000 000 F CFA HT, et 1 000 000 F CFA TTC');
    expect(l.points[0]).toContain('nous, soussignés Awa OUEDRAOGO, BURKINA TECH SARL');
  });
});
