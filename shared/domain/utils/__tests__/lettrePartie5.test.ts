// Partie 5 du manuel — Le texte généré doit reprendre le modèle mot pour mot
import { describe, it, expect } from 'vitest';
import { construireLettrePartie5, dateEnFrancais, numeroSansPrefixe, CHAMP_VIDE, type DonneesLettrePartie5 } from '@domain/utils/lettrePartie5';

const donnees: DonneesLettrePartie5 = {
  entreprise: { raisonSociale: 'BURKINA TECH SARL', adresse: '01 BP 1234 Ouagadougou 01', telephone: '+226 25 00 00 00',
    email: 'contact@burkinatech.bf', ifu: '00012345A', banqueCaution: 'Coris Bank International', qualiteSignataire: 'Directeur Général' },
  signataireNom: 'Jacques KORGO',
  marche: { numeroDao: 'AOO N°2026-042', autoriteContractante: "Ministère de l'Énergie, de l'Eau et de l'Assainissement",
    objetMarche: 'Fourniture de matériel informatique', nomPrm: 'M. Ousmane TRAORE', dateDepot: '2026-11-14', montantCaution: 500_000 },
  totalHT: 2_500_000, totalTTC: 2_950_000, validiteJours: 90, lieu: 'Ouagadougou',
};

describe('construireLettrePartie5', () => {
  const l = construireLettrePartie5(donnees);

  it('objet, appel et formule finale conformes au modèle', () => {
    expect(l.objet).toBe("Soumission pour l'Appel d'Offres Ouvert N°2026-042 relatif à Fourniture de matériel informatique.");
    expect(l.appel).toBe('Madame / Monsieur la Personne Responsable des Marchés,');
    expect(l.formuleFinale).toBe("Veuillez agréer, Madame / Monsieur la Personne Responsable des Marchés, l'assurance de notre considération distinguée.");
  });

  it('point 1 : signataire et entreprise insérés', () => {
    expect(l.points[0]).toBe("1. Après avoir examiné le Dossier d'Appel d'Offres (DAO) visé en objet, dont nous vous accusons formellement réception, nous, soussignés Jacques KORGO, BURKINA TECH SARL, offrons d'exécuter et de livrer lesdites fournitures/travaux conformément au Cahier des Clauses Techniques Particulières (CCTP).");
  });

  it('point 2 : montants HT / TTC en chiffres, TTC en lettres MAJUSCULES', () => {
    expect(l.points[1]).toContain('En chiffres : 2 500 000 F CFA HT, et 2 950 000 F CFA TTC.');
    expect(l.points[1]).toContain('En toutes lettres : DEUX MILLIONS NEUF CENT CINQUANTE MILLE Francs CFA TTC. (Attention : le montant en lettres prévaut juridiquement en cas d\'écart).');
  });

  it('points 4, 5, 6 et signature', () => {
    expect(l.points[3]).toContain('pour une période de 90 jours à compter de la date limite');
    expect(l.points[4]).toBe("5. Nous joignons à la présente la garantie de soumission requise, d'un montant de 500 000 F CFA, délivrée par la banque / la compagnie d'assurance Coris Bank International.");
    expect(l.points[5]).toBe("6. Nous certifions sur l'honneur que notre entreprise n'est pas sous le coup d'une suspension ou d'une exclusion prononcée par l'ARCOP.");
    expect(l.faitA).toBe('Fait à Ouagadougou, le 14 novembre 2026');
    expect(l.signature).toEqual(['Signature :', 'Jacques KORGO, Directeur Général', "Cachet commercial de l'entreprise"]);
  });

  it('champs vides remplacés par « · », jamais de tiret cadratin', () => {
    const vide = construireLettrePartie5({
      ...donnees, signataireNom: null,
      entreprise: { ...donnees.entreprise, adresse: null, telephone: '', email: null, banqueCaution: null, qualiteSignataire: null },
      marche: { ...donnees.marche, nomPrm: null },
    });
    expect(vide.entete.find((x) => x.libelle === 'Adresse')?.valeur).toBe(CHAMP_VIDE);
    expect(vide.destinataire[0]).toEqual({ libelle: "À l'attention de", valeur: CHAMP_VIDE });
    expect(vide.points[4]).toContain(`compagnie d'assurance ${CHAMP_VIDE}.`);
    expect(vide.signature[1]).toBe(`${CHAMP_VIDE}, ${CHAMP_VIDE}`);
    expect(JSON.stringify(vide)).not.toContain('—');
  });
});

describe('utilitaires', () => {
  it('date en français et numéro du DAO sans préfixe', () => {
    expect(dateEnFrancais('2026-11-14')).toBe('14 novembre 2026');
    expect(numeroSansPrefixe('AOO N°2026-042')).toBe('2026-042');
    expect(numeroSansPrefixe('2026-042')).toBe('2026-042');
  });
});
