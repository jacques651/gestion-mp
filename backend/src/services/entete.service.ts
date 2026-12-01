// Partie 4 · En-tête personnalisé commun aux documents PDF (page de garde, CV) : logo à gauche, nom et texte à droite
import fs from 'node:fs';
import { cheminLogo } from '@backend/services/logo.service';

export interface EnteteDocument { logo: string | null; nom: string; texte: string | null }

/** En-tête de l'entreprise (logo s'il existe, texte personnalisé saisi dans « Fiche de l’entreprise »). */
export function enteteEntreprise(entrepriseId: number, nom: string, texte: string | null | undefined, avecLogo = true): EnteteDocument {
  return { logo: avecLogo ? cheminLogo(entrepriseId) : null, nom, texte: texte?.trim() || null };
}

/**
 * Dessine l'en-tête en haut de la page courante et place le curseur sous le filet.
 * Une image illisible est ignorée : le document reste généré sans logo.
 */
export function dessinerEntete(doc: PDFKit.PDFDocument, e: EnteteDocument, couleur = '#0f766e'): void {
  const gauche = doc.page.margins.left;
  const largeur = doc.page.width - gauche - doc.page.margins.right;
  const haut = doc.y;
  const LOGO = { largeur: 80, hauteur: 50 };
  let decalage = 0;
  if (e.logo && fs.existsSync(e.logo)) {
    try { doc.image(e.logo, gauche, haut, { fit: [LOGO.largeur, LOGO.hauteur] }); decalage = LOGO.largeur + 12; } catch { decalage = 0; }
  }
  doc.font('Helvetica-Bold').fontSize(12).fillColor('black').text(e.nom.toUpperCase(), gauche + decalage, haut, { width: largeur - decalage });
  if (e.texte) doc.font('Helvetica').fontSize(8.5).fillColor('#475569').text(e.texte, gauche + decalage, doc.y + 1, { width: largeur - decalage });
  doc.y = Math.max(doc.y, decalage ? haut + LOGO.hauteur : doc.y) + 6;
  doc.moveTo(gauche, doc.y).lineTo(gauche + largeur, doc.y).lineWidth(0.8).strokeColor(couleur).stroke();
  doc.fillColor('black').strokeColor('black');
  doc.x = gauche;
  doc.y += 10;
}

/** Étape 2 · Pied de page de l'entreprise (adresse, contacts, IFU, RCCM), dessiné sur chaque page. */
export function piedEntreprise(e: { adresse: string | null; telephone: string | null; email: string | null; ifu: string | null; rccm: string | null; comptesBancaires?: string | null }): string {
  return [[e.adresse, e.telephone ? `Tél : ${e.telephone}` : null, e.email ? `E-mail : ${e.email}` : null].filter(Boolean).join(' · '),
    [e.ifu ? `IFU : ${e.ifu}` : null, e.rccm ? `RCCM : ${e.rccm}` : null].filter(Boolean).join(' · '),
    // Étape 3 · Comptes bancaires (une ou plusieurs lignes saisies dans « Fiche de l’entreprise »)
    e.comptesBancaires?.replace(/\s*\n\s*/g, ' · ').trim() || null].filter(Boolean).join('\n');
}

export function dessinerPied(doc: PDFKit.PDFDocument, texte: string): void {
  if (!texte) return;
  const gauche = doc.page.margins.left;
  const largeur = doc.page.width - gauche - doc.page.margins.right;
  const y = doc.page.height - doc.page.margins.bottom + 8;
  const { x: x0, y: y0 } = doc;
  const marge = doc.page.margins.bottom;
  doc.page.margins.bottom = 0; // écrire dans la marge sans créer de nouvelle page
  doc.moveTo(gauche, y - 4).lineTo(gauche + largeur, y - 4).lineWidth(0.6).strokeColor('#334155').stroke();
  doc.font('Helvetica').fontSize(7.5).fillColor('#334155').text(texte, gauche, y, { width: largeur, align: 'center', lineBreak: true });
  doc.page.margins.bottom = marge;
  doc.fillColor('black').strokeColor('black');
  doc.x = x0; doc.y = y0;
}
