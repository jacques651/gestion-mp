// Partie 13.4 · Mercuriale officielle DGCMEF : en-tête de prix sur deux lignes, légendes de page, prix « nd »
import { describe, expect, it } from 'vitest';
import { analyserTableau } from '@backend/services/mercuriale-import.parser';

const brut = [
  ['Antenne :', 'Kadiogo'], ['Epicentre :', 'Ouagadougou'],
  ['Code', 'Désignation/Caractéristiques', 'Conditionnement', 'Prix HTVA en FCFA 2026'],
  ['OUAGADOUGOU'], ['Minimum', 'Moyen', 'Maximum'],
  ['03.1.1', 'Fournitures scolaires', '', '', '', ''],
  ['03.1.1.1.1.0.001', 'Agenda grand format', 'Unité', '8 000', '9 165', '10 000'],
  ['Minimum', 'Moyen', 'Maximum'],
  ['Antennes', 'Bankui', 'Kadiogo'], ['Epicentres', 'Dédougou', 'Ouagadougou'], ['Régions', 'Bankui Sourou', 'Kadiogo'],
  ['03.1.1.1.0.0.001', 'Installation de chantier', 'Ensemble', 'nd', 'nd', 'nd'],
  ['03.5.2.4.11.0.001', '1 à 2,5 mns', '', '164 000', '164 000', '164 000'],
  ['03.1.4.5.0.0.001', 'Chaise d’arbitre', 'Ensemble', '175 000', '180 000', '0'],
];

describe('Mercuriale officielle DGCMEF', () => {
  const r = analyserTableau(brut);
  it('lit minimum, moyen et maximum distincts sous l’en-tête « Prix HTVA »', () => {
    expect(r.lignes[0]).toMatchObject({ codeArticle: '03.1.1.1.1.0.001', prixMinimum: 8000, prixMoyen: 9165, prixMaximum: 10000 });
    expect(r.correspondance?.prixMoyen).toMatch(/Moyen/);
  });
  it('ignore sous-en-têtes, légendes et prix « nd » ; unité absente = U', () => {
    expect(r.lignes).toHaveLength(2);
    expect(r.lignes[1].unite).toBe('U');
    expect(r.erreurs).toHaveLength(1);
    expect(r.erreurs[0]).toMatch(/incohérents/);
  });
});
