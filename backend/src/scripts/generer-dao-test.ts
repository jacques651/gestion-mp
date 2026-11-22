// Test de faisabilité OCR — Génère data/test-dao.pdf : un extrait de DAO fictif avec texte et tableau (DQE)
// Usage : npm run test:ocr:generer
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

// npm exécute le script depuis backend/ : INIT_CWD est le dossier où la commande a été tapée (racine du projet)
const racine = process.env.INIT_CWD ?? path.resolve(process.cwd(), '..');
const sortie = path.resolve(racine, 'data', 'test-dao.pdf');
fs.mkdirSync(path.dirname(sortie), { recursive: true });

const doc = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 50, left: 60, right: 60 } });
doc.pipe(fs.createWriteStream(sortie));
const largeur = doc.page.width - 120;

doc.font('Helvetica-Bold').fontSize(14).text('MINISTERE DE LA SANTE', { align: 'center' });
doc.font('Helvetica').fontSize(11).text('Dossier d\'Appel d\'Offres Ouvert N°2026-042', { align: 'center' });
doc.moveDown(1.2);
doc.font('Helvetica-Bold').fontSize(12).text('Objet : Fourniture de matériel informatique');
doc.moveDown(0.6);
doc.font('Helvetica').fontSize(11).text(
  'Date limite de dépôt des offres : 15 décembre 2026 à 9 heures. Montant de la garantie de soumission : 400 000 F CFA. '
  + 'Délai de validité des offres : 90 jours. Les candidats doivent fournir les pièces administratives à jour (ASF, CNSS, ANPE, RCCM).',
  { width: largeur, align: 'justify' });
doc.moveDown(1);
doc.font('Helvetica-Bold').text('Détail quantitatif estimatif');
doc.moveDown(0.5);

// Tableau dessiné (bordures + cellules), comme dans un DAO réel
const colonnes = [{ t: 'N°', l: 40 }, { t: 'Désignation', l: 245 }, { t: 'Unité', l: 70 }, { t: 'Quantité', l: 80 }];
const lignes = [
  ['1', 'Ordinateur portable Core i5', 'Unité', '10'],
  ['2', 'Imprimante laser A4', 'Unité', '4'],
  ['3', 'Onduleur 1500 VA', 'Unité', '10'],
  ['4', 'Rame de papier A4', 'Rame', '200'],
];
const hauteur = 24;
let y = doc.y;
for (const [i, valeurs] of [colonnes.map((c) => c.t), ...lignes].entries()) {
  let x = 60;
  doc.font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').fontSize(11);
  valeurs.forEach((v, j) => {
    doc.rect(x, y, colonnes[j].l, hauteur).lineWidth(0.8).stroke();
    doc.text(v, x + 6, y + 7, { width: colonnes[j].l - 12, lineBreak: false });
    x += colonnes[j].l;
  });
  y += hauteur;
}
doc.y = y + 20;
doc.x = 60;
doc.font('Helvetica').fontSize(10).fillColor('#475569').text('Document fictif généré pour le test de faisabilité OCR de GESTION_MP.');
doc.end();
console.log(`PDF de test créé : ${sortie}`);
