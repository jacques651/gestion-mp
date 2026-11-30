// Partie 3.1, 6 et 13.4 · Retours AGRIDI : DAO Word (.docx) par lots, mercuriale par synonymes, offre anormalement basse
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { lireDocx } from '@backend/services/docx-reader';
import { extraireDaoDocx } from '@backend/services/dao-import.service';
import { extraireLots, extraireMetadonnees, lireMontantDao, lignesDuTableau } from '@backend/services/dao-parser';
import { analyserTableau, lireCsv } from '@backend/services/mercuriale-import.parser';
import { analyserOab } from '@domain/rules/oab.rules';

const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const tc = (t: string, span = 1) => `<w:tc>${span > 1 ? `<w:tcPr><w:gridSpan w:val="${span}"/></w:tcPr>` : ''}${p(t)}</w:tc>`;
const tr = (...c: string[]) => `<w:tr>${c.join('')}</w:tr>`;

/** Petit DAO Word fabriqué en mémoire, construit comme celui d'AGRIDI (2 lots, un DQE par lot). */
async function docxTest(): Promise<Buffer> {
  const dqe = (n: string) => `<w:tbl>${tr(tc('N°'), tc('DESIGNATION DES OUVRAGES'), tc('Unité'), tc('Quantité'), tc('Prix en F.CFA', 2))}
    ${tr(tc(''), tc(''), tc(''), tc(''), tc('Unitaire'), tc('Total'))}
    ${tr(tc('I-TERRASSEMENT', 6))}
    ${tr(tc('I.1'), tc(`Installation du chantier ${n}`), tc('Ens'), tc('ff'), tc(''), tc(''))}
    ${tr(tc('I.2'), tc('Fouilles en puits pour semelles'), tc('m³'), tc('11 ,664'), tc(''), tc(''))}
    ${tr(tc('I.3'), tc('Béton de propreté dosé à 150 kg'), tc('m³'), tc('2,5'), tc(''), tc(''))}</w:tbl>`;
  const corps = [
    p('DEMANDE DE PRIX N° :'), p('2026-003/RKLS/PSBT/CBSM/PRCP POUR LES TRAVAUX DE CONSTRUCTION DE SALLES DE CLASSES'),
    p('Autorité contractante :'), p('Commune de Boussouma'),
    p('Source de financement : Fonds Miniers de Développement (FMD) /Fonds Propres.'),
    p('Lot 1 : Construction de trois (03) salles de classes à Zanzi'),
    p('Lot 2 : Construction d’air d’attente au CSPS'),
    p('- Lot 1 : enveloppe prévisionnelle : vingt-cinq millions (25 423 729) Francs.CFA.HTVA ; soit trente millions (30 000 000) francs. CFA TTC; source de financement : FMD+Fonds Propres ;'),
    p('-Lot 2 : enveloppe prévisionnelle : deux millions (2 372 881) Francs.CFA.HTVA ; soit (2 800 000) francs. CFA TTC; source de financement : Fonds Propres'),
    p('Le montant de la garantie financière de soumission est de : Lot 1 : huit cent mille (800 000) F CFA ; Lot 2 : cinquante mille (50 000) F CFA ;'),
    p('Personne Responsable de la commande publique : DIAO Dramane Adresse : Mairie de Boussouma'),
    dqe('lot 1'), dqe('lot 2'),
  ].join('');
  const zip = new JSZip();
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${corps}</w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('P2 · DAO Word (.docx)', () => {
  it('lit paragraphes et tableaux dans l’ordre, cellules fusionnées répétées', async () => {
    const r = await lireDocx(await docxTest());
    expect(r.tableaux).toHaveLength(2);
    expect(r.tableaux[0].rows[0].cells.map((c) => c.content)).toEqual(['N°', 'DESIGNATION DES OUVRAGES', 'Unité', 'Quantité', 'Prix en F.CFA', 'Prix en F.CFA']);
    expect(r.texte.indexOf('Commune de Boussouma')).toBeLessThan(r.texte.indexOf('Installation du chantier lot 1'));
  });

  it('extrait autorité, numéro, PRM, financement et les lots avec enveloppe, caution et DQE', async () => {
    const r = await extraireDaoDocx(await docxTest());
    const m = r.metadonnees;
    expect(m.autorite).toBe('Commune de Boussouma');
    expect(m.numeroDao).toContain('2026-003/RKLS/PSBT/CBSM/PRCP');
    expect(m.nomPrm).toBe('DIAO Dramane');
    expect(m.sourceFinancement).toBe('Fonds Miniers de Développement (FMD) /Fonds Propres');
    expect(m.objet).toMatch(/^Travaux de construction de salles de classes/i);
    expect(m.lots).toEqual([
      { numero: 1, intitule: 'Construction de trois (03) salles de classes à Zanzi', montantHT: 25423729, montantTTC: 30000000, source: 'FMD+Fonds Propres', caution: 800000, tableau: 0 },
      { numero: 2, intitule: 'Construction d’air d’attente au CSPS', montantHT: 2372881, montantTTC: 2800000, source: 'Fonds Propres', caution: 50000, tableau: 1 },
    ]);
    // « ff » vaut 1, « 11 ,664 » vaut 11,664 ; la ligne de chapitre fusionnée est ignorée
    expect(r.tableaux[0].lignes.map((l) => [l.numero, l.quantite])).toEqual([['I.1', 1], ['I.2', 11.664], ['I.3', 2.5]]);
  });

  it('refuse proprement un fichier Word illisible', async () => {
    await expect(extraireDaoDocx(Buffer.from('PK pas un zip'))).rejects.toThrow(/Word/);
  });

  it('ignore les objets de modèle à compléter et les lots sans montant', () => {
    expect(extraireMetadonnees('Objet : Notification du marché [insérer le numéro]\nObjet : Travaux de forage').objet).toBe('Travaux de forage');
    expect(extraireLots('Lot 1 : Construction d’un forage')).toEqual([]);
    expect(lireMontantDao('forfait')).toBe(1);
    expect(lignesDuTableau({ rows: [] })).toBeNull();
  });

  // Vrai DAO du client : utilisé seulement s'il est présent sur le poste (non versionné)
  const reel = path.resolve(__dirname, '../../../../data/test-dao-agridi.docx');
  it.skipIf(!fs.existsSync(reel))('DAO AGRIDI réel : 3 lots et 3 DQE', async () => {
    const r = await extraireDaoDocx(fs.readFileSync(reel));
    expect(r.metadonnees.autorite).toBe('Commune de Boussouma');
    expect(r.metadonnees.lots?.map((l) => [l.montantHT, l.caution])).toEqual([[25423729, 800000], [16523513, 500000], [2372881, 50000]]);
    expect(r.metadonnees.lots?.every((l) => l.tableau !== undefined)).toBe(true);
  });
});

describe('P1 · Mercuriale : intitulés lus tels quels', () => {
  it('reconnaît les synonymes et garde les intitulés d’origine', () => {
    const r = analyserTableau(lireCsv('MERCURIALE 2026\nN°;Libellé;U;Prix mini;Prix moyen;Prix maxi\n01.01;Ciment;Tonne;90 000;95 000;100 000'));
    expect(r.lignes).toEqual([{ codeArticle: '01.01', designation: 'Ciment', unite: 'Tonne', prixMinimum: 90000, prixMoyen: 95000, prixMaximum: 100000 }]);
    expect(r.correspondance).toMatchObject({ codeArticle: 'N°', designation: 'Libellé', unite: 'U', prixMinimum: 'Prix mini', prixMaximum: 'Prix maxi' });
    expect(r.titre).toBe('MERCURIALE 2026');
  });

  it('une seule colonne « Prix Unitaire HT » : minimum = moyen = maximum ; sans code, code généré', () => {
    const r = analyserTableau(lireCsv('Désignation;Unité;Prix Unitaire HT\nChapitre 1 · Gros œuvre;;\nSable;m³;7 500\nGravier;m³;12 000'));
    expect(r.erreurs).toEqual([]);
    expect(r.lignes.map((l) => [l.codeArticle, l.designation, l.prixMinimum, l.prixMoyen, l.prixMaximum])).toEqual([['L1', 'Sable', 7500, 7500, 7500], ['L2', 'Gravier', 12000, 12000, 12000]]);
    expect(r.correspondance?.prixUnique).toBe('Prix Unitaire HT');
  });
});

describe('P6 · Offre anormalement basse (M = 0,6 E + 0,4 P)', () => {
  it('calcule M, les bornes et l’écart au prévisionnel', () => {
    const r = analyserOab(20_000_000, 25_000_000, 22_000_000);
    expect(r.moyennePonderee).toBe(23_800_000);
    expect(r.borneBasse).toBe(20_230_000);
    expect(r.statut).toBe('ANORMALEMENT_BASSE');
    expect(r.ecartPrevisionnelPct).toBe(-20);
    expect(analyserOab(24_000_000, 25_000_000, 22_000_000).statut).toBe('CONFORME');
    expect(analyserOab(24_000_000, 25_000_000, 22_000_000, 0.95, 1.05).statut).toBe('CONFORME');
    expect(analyserOab(40_000_000, 25_000_000).statut).toBe('ANORMALEMENT_ELEVEE');
    expect(analyserOab(1000, null).statut).toBe('INCONNU');
  });
});

describe('P3 · OCR des images d’un DAO natif', () => {
  it('compte les images et n’ajoute que les lignes nouvelles de l’OCR', async () => {
    const { compterImages, fusionnerTextes } = await import('@backend/services/dao-import.service');
    expect(compterImages({ kids: [{ type: 'paragraph' }, { type: 'image' }, { type: 'table', rows: [{ cells: [{ type: 'picture' }] }] }] })).toBe(2);
    expect(compterImages(null)).toBe(0);
    expect(fusionnerTextes('Autorité contractante\nCommune de Boussouma', 'Commune de  Boussouma\nCamion benne 8 m3\nab')).toBe('Autorité contractante\nCommune de Boussouma\n\nCamion benne 8 m3');
    expect(fusionnerTextes('A long texte', 'A long texte')).toBe('A long texte');
  });
});

describe('Étape 2 · Chapitres du DQE à l’import', () => {
  it('titre fusionné, sous-chapitre numéroté, note ignorée, chapitre complété par « SOUS TOTAL IV »', () => {
    const t = { rows: [
      ['N°', 'Désignation', 'Unité', 'Quantité'], ['I-TERRASSEMENT', 'I-TERRASSEMENT', 'I-TERRASSEMENT', 'I-TERRASSEMENT'],
      ['I.1', 'Installation du chantier', 'Ens', 'ff'], ['SOUS TOTAL I', 'SOUS TOTAL I', 'SOUS TOTAL I', 'SOUS TOTAL I'],
      ['Fourniture et pose y compris sujétions', 'Fourniture et pose y compris sujétions', 'Fourniture et pose y compris sujétions', 'Fourniture et pose y compris sujétions'],
      ['4.1', 'Tôle bac pré laqué', 'm²', '120'], ['SOUS TOTAL IV', 'SOUS TOTAL IV', 'SOUS TOTAL IV', 'SOUS TOTAL IV'],
      ['VII', 'Électricité', '', ''], ['7.1', 'Réseau électrique', '', ''], ['7.1.1', 'Gaines et fileries courant fort', 'Ens', '1'],
      ['Sous-total VII-1', '', '', ''], ['7.2', 'Appareillages', '', ''], ['7.2.1', 'Luminaire LED 2x36W apparent', 'U', '7'],
      ['V-MENUISERIE', 'V-MENUISERIE', 'V-MENUISERIE', 'V-MENUISERIE'], ['Fourniture et pose y compris sujétions', 'Fourniture et pose y compris sujétions', '', ''],
      ['5.1', 'Porte métallique vitrée', 'U', '4'], ['TOTAL GENERAL HORS TVA', '', '', '12'],
    ].map((r) => ({ cells: r.map((content) => ({ content })) })) };
    expect(lignesDuTableau(t as never)!.map((x) => [x.numero, x.chapitre ?? null, x.sousChapitre ?? null])).toEqual([
      ['I.1', 'I-TERRASSEMENT', null],
      ['4.1', 'IV · Fourniture et pose y compris sujétions', null],
      ['7.1.1', 'VII · Électricité', '7.1 · Réseau électrique'],
      ['7.2.1', 'VII · Électricité', '7.2 · Appareillages'],
      ['5.1', 'V-MENUISERIE', null],
    ]);
  });
});

describe('Délai d’exécution à l’import', () => {
  it('par lot (« 90 jours pour les lots 1 et 2, 30 jours pour le lot 3 »), en mois, modèles à compléter ignorés', async () => {
    const { extraireDelais } = await import('@backend/services/dao-parser');
    const r = extraireDelais('3. Le délai d’exécution de quatre-vingt-dix (90) jours pour les lots 1 et 2 et trente (30) jours pour le lot 3.');
    expect([...r.parLot.entries()]).toEqual([[1, 90], [2, 90], [3, 30]]);
    expect(extraireDelais('Délai d’exécution : trois (03) mois.').global).toBe(90);
    expect(extraireDelais('Le délai d’exécution est de ____ jours [à compléter]')).toEqual({ global: undefined, parLot: new Map() });
  });
  const reel = path.resolve(__dirname, '../../../../data/test-dao-agridi.docx');
  it.skipIf(!fs.existsSync(reel))('DAO AGRIDI réel : 90, 90 et 30 jours', async () => {
    const r = await extraireDaoDocx(fs.readFileSync(reel));
    expect(r.metadonnees.lots?.map((l) => l.delaiJours)).toEqual([90, 90, 30]);
  });
});
