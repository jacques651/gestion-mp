// Étape 2 · DQE par chapitres, BPU en lettres, arrêté du devis, lettre « Demande de prix »
import { describe, it, expect } from 'vitest';
import { arreteDevis, controlerCoherenceOffre, numeroChapitre, prixUnitaireEnLettres, structurerDqe } from '@domain/rules/dqe.rules';
import { construireLettreDpx, dateAvecJour } from '@domain/utils/lettreDpx';
import { formaterMontant } from '@domain/utils/nombreEnLettres';

const l = (numItem: string, totalHT: number, chapitre?: string, sousChapitre?: string) =>
  ({ numItem, designation: `Ouvrage ${numItem}`, unite: 'm³', quantite: 1, prixUnitaireHT: totalHT, totalHT, chapitre, sousChapitre });

describe('DQE structuré', () => {
  it('chapitres, sous-chapitres imbriqués et sous-totaux (modèle Kongoussi)', () => {
    const d = structurerDqe([l('0.1', 150000, '0 · Travaux préparatoires'), l('0.2', 100000, '0 · Travaux préparatoires'),
      l('7.1.1', 400000, 'VII · Électricité', '7.1 · Réseau électrique'), l('7.2.1', 140000, 'VII · Électricité', '7.2 · Appareillages'), l('7.2.2', 80000, 'VII · Électricité', '7.2 · Appareillages')]);
    expect(d.chapitres.map((c) => [c.titre, c.sousTotal])).toEqual([['0 · Travaux préparatoires', 250000], ['VII · Électricité', 620000]]);
    expect(d.chapitres[1].sousChapitres.map((s) => s.sousTotal)).toEqual([400000, 220000]);
    expect(d.totalHT).toBe(870000);
    expect(controlerCoherenceOffre(d, 870000)).toEqual([]);
    expect(controlerCoherenceOffre(d, 900000)[0]).toContain('Total HT de la lettre');
  });
  it('numéro de chapitre, BPU en lettres (minuscules, jamais « zéro » sur un chapitre), arrêté du devis', () => {
    expect(numeroChapitre('I-TERRASSEMENT')).toBe('I');
    expect(numeroChapitre('7.1 · Réseau')).toBe('7.1');
    expect(prixUnitaireEnLettres(2500)).toBe('deux mille cinq cents');
    expect(arreteDevis(56829296, formaterMontant)).toBe('Arrêté le présent devis à la somme de : Cinquante-six millions huit cent vingt-neuf mille deux cent quatre-vingt-seize (56 829 296) FRANCS CFA TTC.');
  });
});

describe('Lettre « Demande de prix »', () => {
  it('alinéas a à n, montants HT et TTC en lettres, NÉANT par défaut, date avec le jour', () => {
    expect(dateAvecJour('2026-09-02')).toBe('2 septembre 2026, jour de mercredi');
    const lt = construireLettreDpx({ date: '2026-09-02', autorite: 'Mairie de Kongoussi', numeroDao: 'DPX N°2026-004/RKLS/PBAM/CKGS/PRCP', objet: 'Travaux de construction d’un bâtiment administratif',
      lot: 'Lot 1', totalHT: 48160420, totalTTC: 56829296, rabais: null, soumissionnaire: 'AGRIDI SARL', signataire: 'SAWADOGO Tongnoma Sonia Karelle', qualite: 'Gérante', additifs: null });
    expect(lt.alineas.map((a) => a.lettre).join('')).toBe('abcdefghijklmn');
    expect(lt.reference).toBe('ADP : N° 2026-004/RKLS/PBAM/CKGS/PRCP');
    expect(lt.alineas[0].texte).toContain('NÉANT');
    expect(lt.alineas[2].texte).toContain('Quarante-huit millions cent soixante mille quatre cent vingt (48 160 420) F CFA HT');
    expect(lt.alineas[2].texte).toContain('(56 829 296) FRANCS CFA TTC');
    expect(lt.signature.at(-1)!.valeur).toBe('du 2 septembre 2026, jour de mercredi');
  });
});
