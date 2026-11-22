// Partie 3.1 du manuel (conformité) · Variations réelles des DAO DGCMEF
import { describe, it, expect } from 'vitest';
import { estLigneValide, lignesDuTableau, extraireNumeroDao, extraireDateLimite, extraireCaution, extraireMetadonnees } from '@backend/services/dao-parser';

describe('extraireNumeroDao', () => {
  it.each([
    ['AOO N°2026-042', 'AOO N°2026-042'],
    ["Appel d'Offres Ouvert N° 2026-042", 'AOO N°2026-042'],
    ['Appel d’offres ouvert n°2026/042/MS/SG/DMP', 'AOO N°2026-042/MS/SG/DMP'],
    ['N° DAO : 2026-042', 'DAO N°2026-042'],
    ['Référence : AOO/2026/042', 'AOO N°2026-042'],
    ['Demande de prix N°2026-015', 'DPX N°2026-015'],
    ["Appel d'offres restreint N° 2026-007", 'AOR N°2026-007'],
  ])('%s', (texte, attendu) => expect(extraireNumeroDao(texte)).toBe(attendu));
  it('null si absent', () => expect(extraireNumeroDao('Aucun numéro ici')).toBeNull());
});

describe('extraireDateLimite', () => {
  it.each([
    ['Date limite : 15 décembre 2026 à 10h00', '2026-12-15', '10:00'],
    ['Date limite de dépôt : 15/12/2026', '2026-12-15', undefined],
    ['Date limite de dépôt : 15 Décembre 2026', '2026-12-15', undefined],
    ['Les offres seront déposées au plus tard le 15 décembre 2026 à 9 heures 30', '2026-12-15', '09:30'],
    ['Le 15 décembre 2026 à 10h00 TU', '2026-12-15', '10:00'],
    ['Date limite de remise des offres : le 1er mars 2027', '2027-03-01', undefined],
  ])('%s', (texte, date, heure) => expect(extraireDateLimite(texte)).toEqual({ date, heure }));
  it('null si absent', () => expect(extraireDateLimite('Rien')).toBeNull());
});

describe('extraireCaution', () => {
  it.each([
    ['Caution de soumission : 400 000 FCFA', 400000],
    ['garantie de soumission de 400.000 F CFA', 400000],
    ["une garantie de soumission d'un montant de Quatre cent mille (400 000) francs CFA", 400000],
    ['Montant de la caution : 400 000 FCFA', 400000],
    ['Caution : 1 250 000 F.CFA', 1250000],
  ])('%s', (texte, v) => expect(extraireCaution(texte)).toBe(v));
  it('null sans mot-clé caution', () => expect(extraireCaution('Budget : 400 000 FCFA')).toBeNull());
});

describe('extraireMetadonnees (document composite)', () => {
  it('nettoie les balises HTML et entités sans tronquer les champs du DAO', () => {
    const texte = `<div>AOO N°2026-042</div>
<p>Autorité contractante : Ministère<br>de la Santé &amp; de l’Hygiène</p>
<p>Objet : Fourniture de matériel<br/>informatique</p>
<p>PRM : Mme Awa<br />OUEDRAOGO</p>
<p>Date limite : 15 décembre 2026 à 10h00</p>
<p>Caution : 400&nbsp;000 FCFA</p>`;
    expect(extraireMetadonnees(texte)).toEqual({
      numeroDao: 'AOO N°2026-042', autorite: 'Ministère de la Santé & de l’Hygiène',
      objet: 'Fourniture de matériel informatique', nomPrm: 'Mme Awa OUEDRAOGO',
      dateLimite: '2026-12-15', heureLimite: '10:00', caution: 400000,
    });
  });
  it('assemble les extracteurs', () => {
    const m = extraireMetadonnees(`MINISTERE DE LA SANTE\nRéférence : AOO/2026/042\nObjet : Fournitures de bureau\nDate limite de dépôt : 15 Décembre 2026 à 10h00\nMontant de la caution : 400.000 F CFA`);
    expect(m).toMatchObject({ numeroDao: 'AOO N°2026-042', dateLimite: '2026-12-15', heureLimite: '10:00', caution: 400000, objet: 'Fournitures de bureau' });
  });
});

// Tableaux aux en-têtes variables
const tab = (...rows: string[][]) => ({ type: 'table', rows: rows.map((r) => ({ cells: r.map((c) => ({ content: c })) })) });

describe('lignesDuTableau (variantes)', () => {
  it('nettoie les en-têtes, désignations, unités et numéros HTML avant le filtrage', () => {
    expect(lignesDuTableau(tab(
      ['<b>N°</b>', '<p>Désignation</p>', 'Unité', 'Qté'],
      ['<span>1</span>', 'Rame<br>Papier &amp; carton', '<b>Paquet</b>', '1&nbsp;200'],
      ['2', 'Classeur</BR>à levier', 'U', '20'],
    ))).toEqual([
      { numero: '1', designation: 'Rame Papier & carton', unite: 'Paquet', quantite: 1200 },
      { numero: '2', designation: 'Classeur à levier', unite: 'U', quantite: 20 },
    ]);
  });
  it('« Article » et « Qté »', () => {
    expect(lignesDuTableau(tab(['N°', 'Article', 'Qté'], ['1', 'Rame de papier A4', '50'], ['2', 'Classeur à levier', '20']))?.[0]).toEqual({ numero: '1', designation: 'Rame de papier A4', unite: '', quantite: 50 });
  });
  it('« Libellé » et « Nombre »', () => {
    expect(lignesDuTableau(tab(['Libellé', 'Unité', 'Nombre'], ['Chaise visiteur', 'U', '12'], ['Table de réunion', 'U', '2']))?.[0]).toMatchObject({ designation: 'Chaise visiteur', unite: 'U', quantite: 12 });
  });
  it('en-tête en 2e ligne sous un titre fusionné', () => {
    expect(lignesDuTableau(tab(['LOT 1 · Fournitures'], ['Désignation', 'Quantité'], ['Stylo à bille', '100'], ['Agrafeuse', '10']))?.[0]).toMatchObject({ designation: 'Stylo à bille', quantite: 100 });
  });
  it('sans en-tête reconnu : colonnes devinées d\'après le contenu', () => {
    expect(lignesDuTableau(tab(['A', 'B', 'C'], ['1', 'Ordinateur portable', '5'], ['2', 'Imprimante laser', '2']))).toHaveLength(2);
  });
  it('tableau mal formé ou sans quantités : null, jamais d\'exception', () => {
    expect(lignesDuTableau({ type: 'table' })).toBeNull();
    expect(lignesDuTableau({ type: 'table', rows: [{} as never, {} as never] })).toBeNull();
    expect(lignesDuTableau(tab(['Nom', 'Adresse'], ['DGCMEF', 'Ouagadougou']))).toBeNull();
  });
});

describe('estLigneValide et faux positifs', () => {
  it.each(['Marché N°AAIARCEP/00/02/0', 'Contrat N° 2026-14', 'AAI-ARCEP/2026', 'N° 12/2026', '12345', '---', 'Kit', '2026-042/MS 12'])('rejette « %s »', (d) => {
    expect(estLigneValide({ designation: d })).toBe(false);
  });
  it.each(['Ordinateur portable', 'Rame de papier A4', 'Ciment CPJ 45', 'Cartouche HP 305'])('accepte « %s »', (d) => {
    expect(estLigneValide({ designation: d })).toBe(true);
  });
  it('tableau de références d\'un AMI ignoré', () => {
    expect(lignesDuTableau(tab(['Désignation', 'Quantité'], ['Marché N°AAIARCEP/00/02/0', '1'], ['Contrat N°2025/014', '2'], ['Rame de papier A4', '5']))).toBeNull();
  });
  it('colonne quantité faite de dates ou de références : tableau ignoré', () => {
    expect(lignesDuTableau(tab(['Désignation', 'Quantité'], ['Dépôt des offres', '15/12/2026'], ['Ouverture des plis', '16/12/2026']))).toBeNull();
  });
  it('moins de 2 vraies lignes après filtrage : null', () => {
    expect(lignesDuTableau(tab(['Désignation', 'Quantité'], ['Rame de papier A4', '5'], ['Marché N°2026-01', '1']))).toBeNull();
  });
});
