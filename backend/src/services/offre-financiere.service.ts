// Étape 2 · Offre financière au format des dossiers réels : DQE (chapitres, sous-totaux, arrêté en lettres),
// BPU (prix en chiffres et en lettres) et lettre de soumission modèle « Demande de prix »
import PDFDocument from 'pdfkit';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { dateEnFrancais, montantsLettre } from '@domain/utils/lettrePartie5';
import { arreteDevis, controlerCoherenceOffre, numeroChapitre, prixUnitaireEnLettres, structurerDqe, type DqeStructure } from '@domain/rules/dqe.rules';
import { construireLettreDpx, type DonneesLettreDpx } from '@domain/utils/lettreDpx';
import { getMarcheById } from '@backend/services/marche.service';
import { listerLignes } from '@backend/services/lignes.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { dessinerEntete, dessinerPied, enteteEntreprise, piedEntreprise } from '@backend/services/entete.service';

export interface OptionsOffre { lieu?: string; date?: string; signataireNom?: string | null; qualiteSignataire?: string | null; estFinancementExterieur?: boolean }
export type ResultatPdf = { ok: true; pdf: Buffer; totalHT: number; tva: number; totalTTC: number; ecarts: string[] } | { ok: false; statut: 400 | 404; erreur: string };

/** « 238.913 » → « 238,913 », « 1250 » → « 1 250 » (sans Intl : l'exécutable n'a pas les données françaises). */
export const formaterQuantite = (q: number) => {
  const [e, d] = String(Math.round(q * 1000) / 1000).split('.');
  return `${e.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${d ? `,${d}` : ''}`;
};

const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Document A4 avec en-tête et pied de page de l'entreprise sur chaque page. */
function nouveauDocument(titre: string, auteur: string, entete: ReturnType<typeof enteteEntreprise>, pied: string): { doc: PDFKit.PDFDocument; fin: Promise<Buffer> } {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 40, bottom: 60, left: 45, right: 45 }, info: { Title: titre, Author: auteur } });
  const morceaux: Buffer[] = [];
  const fin = new Promise<Buffer>((ok, ko) => { doc.on('data', (c: Buffer) => morceaux.push(c)); doc.on('end', () => ok(Buffer.concat(morceaux))); doc.on('error', ko); });
  dessinerEntete(doc, entete);
  dessinerPied(doc, pied);
  doc.on('pageAdded', () => dessinerPied(doc, pied));
  return { doc, fin };
}

type Style = 'entete' | 'chapitre' | 'sousChapitre' | 'ligne' | 'sousTotal' | 'total';

/** Tableau à colonnes fixes ; chaque ligne a un style (en-tête répété en haut de chaque nouvelle page). */
function tableau(doc: PDFKit.PDFDocument, largeurs: number[], alignements: ('left' | 'right' | 'center')[], entetes: string[], lignes: { cellules: string[]; style: Style }[]) {
  const gauche = doc.page.margins.left;
  const largeur = doc.page.width - gauche - doc.page.margins.right;
  const xs = largeurs.reduce<number[]>((acc, f, i) => [...acc, acc[i] + f * largeur], [gauche]);
  const rangee = (cellules: string[], style: Style) => {
    const gras = style !== 'ligne';
    const police = gras ? 'Helvetica-Bold' : 'Helvetica';
    // Titre de chapitre et totaux : texte sur toute la largeur utile (cellules fusionnées)
    const fusion = style === 'chapitre' || style === 'sousChapitre';
    const largeurCellule = (i: number) => (fusion && i === 1 ? largeurs.slice(1).reduce((s, f) => s + f, 0) : largeurs[i]) * largeur - 6;
    const hauteur = Math.max(...cellules.map((c, i) => (fusion && i > 1 ? 0 : doc.font(police).fontSize(8.5).heightOfString(c || ' ', { width: largeurCellule(i) })))) + 6;
    if (doc.y + hauteur > doc.page.height - doc.page.margins.bottom) { doc.addPage(); if (style !== 'entete') rangee(entetes, 'entete'); }
    const y = doc.y;
    const fond = style === 'entete' ? '#d9e2ef' : style === 'chapitre' ? '#eef2f7' : style === 'sousTotal' || style === 'total' ? '#f5f5f5' : null;
    if (fond) doc.rect(gauche, y, largeur, hauteur).fill(fond).fillColor('black');
    cellules.forEach((c, i) => {
      if (fusion && i > 1) return;
      doc.font(police).fontSize(8.5).text(c, xs[i] + 3, y + 3, { width: largeurCellule(i), align: fusion && i === 1 ? 'left' : alignements[i] });
    });
    doc.lineWidth(0.4).strokeColor('#475569').rect(gauche, y, largeur, hauteur).stroke();
    for (let i = 1; i < xs.length - 1; i++) if (!(fusion && i > 1)) doc.moveTo(xs[i], y).lineTo(xs[i], y + hauteur).stroke();
    doc.strokeColor('black');
    doc.x = gauche; doc.y = y + hauteur;
  };
  rangee(entetes, 'entete');
  for (const l of lignes) rangee(l.cellules, l.style);
}

/** Données communes : marché, entreprise, lignes structurées en chapitres, totaux selon le régime fiscal. */
async function preparer(marcheId: number, entrepriseId: number, o: OptionsOffre) {
  const detail = await getMarcheById(marcheId, entrepriseId);
  if (!detail) return { ok: false as const, statut: 404 as const, erreur: 'Marché introuvable.' };
  const entreprise = await getEntreprise(entrepriseId);
  if (!entreprise) return { ok: false as const, statut: 404 as const, erreur: 'Entreprise introuvable.' };
  const lignes = await listerLignes(marcheId);
  if (!lignes.length) return { ok: false as const, statut: 400 as const, erreur: "Ajoutez au moins une ligne à l'offre financière." };
  const dqe = structurerDqe(lignes.map((l) => ({ ...l, unite: l.unite })));
  const t = montantsLettre(lignes.map((l) => l.totalHT), entreprise.regimeImposition, !!o.estFinancementExterieur);
  return { ok: true as const, m: detail.marche, entreprise, dqe, ...t };
}

/** Titre, lot et clôture (« Fait à…, le… », qualité, nom) communs au DQE et au BPU. */
function titreDocument(doc: PDFKit.PDFDocument, titre: string, m: { objetMarche: string; lot: string | null }) {
  doc.moveDown(0.5).font('Helvetica-Bold').fontSize(13).text(titre, { align: 'center' });
  const sous = m.lot ? `${m.lot.toUpperCase()}` : m.objetMarche.replace(/\s+/g, ' ').toUpperCase();
  doc.moveDown(0.3).fontSize(9.5).text(sous, { align: 'center' }).moveDown(0.6);
}
function cloture(doc: PDFKit.PDFDocument, o: OptionsOffre, qualite: string | null, signataire: string | null) {
  if (doc.y > doc.page.height - doc.page.margins.bottom - 90) doc.addPage();
  const gauche = doc.page.margins.left;
  const largeur = doc.page.width - gauche - doc.page.margins.right;
  doc.moveDown(1).font('Helvetica-Bold').fontSize(10).text(`Fait à ${o.lieu?.trim() || 'Ouagadougou'}, le ${dateEnFrancais(o.date || aujourdhui())}`, gauche, doc.y);
  doc.moveDown(0.6).font('Helvetica-Bold').text(qualite?.trim() || 'Le Soumissionnaire', gauche, doc.y, { width: largeur, align: 'right', underline: true });
  doc.moveDown(3).text(signataire?.trim() || '', { width: largeur, align: 'right' });
}

/** Lignes du DQE : titres de chapitre, lignes, sous-totaux de sous-chapitre puis de chapitre. */
export function lignesTableauDqe(dqe: DqeStructure, avecQuantites: boolean): { cellules: string[]; style: Style }[] {
  const r: { cellules: string[]; style: Style }[] = [];
  const vide = avecQuantites ? ['', '', '', ''] : ['', '', ''];
  for (const ch of dqe.chapitres) {
    if (ch.titre) r.push({ cellules: [numeroChapitre(ch.titre) === ch.titre ? '' : numeroChapitre(ch.titre), ch.titre.replace(/^\s*([IVXLC]+|\d+)\s*[·.-]\s*/, ''), ...vide], style: 'chapitre' });
    for (const sc of ch.sousChapitres) {
      if (sc.titre) r.push({ cellules: [numeroChapitre(sc.titre) === sc.titre ? '' : numeroChapitre(sc.titre), sc.titre.replace(/^\s*\d+\.\d+\s*[·.-]\s*/, ''), ...vide], style: 'sousChapitre' });
      for (const l of sc.lignes) {
        r.push({ cellules: avecQuantites
          ? [l.numItem, l.designation, l.unite ?? '', formaterQuantite(l.quantite), formaterMontant(l.prixUnitaireHT), formaterMontant(l.totalHT)]
          : [l.numItem, l.designation, l.unite ?? '', formaterMontant(l.prixUnitaireHT), prixUnitaireEnLettres(l.prixUnitaireHT)], style: 'ligne' });
      }
      if (avecQuantites && sc.titre && ch.sousChapitres.length > 1) r.push({ cellules: ['', `Sous-total ${numeroChapitre(sc.titre)}`, '', '', '', formaterMontant(sc.sousTotal)], style: 'sousTotal' });
    }
    if (avecQuantites && ch.titre) r.push({ cellules: ['', `Sous-total ${numeroChapitre(ch.titre)}`, '', '', '', formaterMontant(ch.sousTotal)], style: 'sousTotal' });
  }
  return r;
}

/** DQE : chapitres, sous-totaux, Total général HTVA, TVA, TTC, arrêté en lettres et signature. */
export async function genererDqePdf(marcheId: number, entrepriseId: number, o: OptionsOffre = {}): Promise<ResultatPdf> {
  const p = await preparer(marcheId, entrepriseId, o);
  if (!p.ok) return p;
  const { doc, fin } = nouveauDocument(`DQE ${p.m.numeroDao}`, p.entreprise.raisonSociale, enteteEntreprise(entrepriseId, p.entreprise.raisonSociale, p.entreprise.enteteTexte), piedEntreprise(p.entreprise));
  titreDocument(doc, 'DEVIS QUANTITATIF ET ESTIMATIF', p.m);
  const taux = p.totalHT ? Math.round((p.tva / p.totalHT) * 100) : 0;
  tableau(doc, [0.07, 0.47, 0.07, 0.09, 0.13, 0.17], ['center', 'left', 'center', 'right', 'right', 'right'],
    ['N°', 'Désignation de l’ouvrage', 'Unité', 'Qté', 'Prix unitaire en FCFA', 'Prix total en FCFA'],
    [...lignesTableauDqe(p.dqe, true),
      { cellules: ['', 'Total général HTVA', '', '', '', formaterMontant(p.totalHT)], style: 'total' },
      { cellules: ['', `TVA (${taux} %)`, '', '', '', formaterMontant(p.tva)], style: 'total' },
      { cellules: ['', 'Total général TTC', '', '', '', formaterMontant(p.totalTTC)], style: 'total' }]);
  doc.moveDown(0.8).font('Helvetica').fontSize(10).text(arreteDevis(p.totalTTC, formaterMontant), doc.page.margins.left, doc.y);
  cloture(doc, o, o.qualiteSignataire ?? p.entreprise.qualiteSignataire, o.signataireNom ?? null);
  doc.end();
  return { ok: true, pdf: await fin, totalHT: p.totalHT, tva: p.tva, totalTTC: p.totalTTC, ecarts: controlerCoherenceOffre(p.dqe, p.totalHT) };
}

/** BPU : prix unitaire en chiffres et en lettres ; lignes de chapitre sans prix (jamais « zéro »). */
export async function genererBpuPdf(marcheId: number, entrepriseId: number, o: OptionsOffre = {}): Promise<ResultatPdf> {
  const p = await preparer(marcheId, entrepriseId, o);
  if (!p.ok) return p;
  const { doc, fin } = nouveauDocument(`BPU ${p.m.numeroDao}`, p.entreprise.raisonSociale, enteteEntreprise(entrepriseId, p.entreprise.raisonSociale, p.entreprise.enteteTexte), piedEntreprise(p.entreprise));
  titreDocument(doc, 'BORDEREAU DES PRIX UNITAIRES', p.m);
  tableau(doc, [0.07, 0.45, 0.08, 0.14, 0.26], ['center', 'left', 'center', 'right', 'left'],
    ['N°', 'Désignation de l’ouvrage', 'Unité', 'Prix unitaire en chiffre', 'Prix unitaire en lettre'], lignesTableauDqe(p.dqe, false));
  cloture(doc, o, o.qualiteSignataire ?? p.entreprise.qualiteSignataire, o.signataireNom ?? null);
  doc.end();
  return { ok: true, pdf: await fin, totalHT: p.totalHT, tva: p.tva, totalTTC: p.totalTTC, ecarts: [] };
}

/** Lettre de soumission, modèle « Demande de prix » (alinéas a à n), avec en-tête et pied de page de l'entreprise. */
export async function rendreLettreDpx(d: DonneesLettreDpx, entrepriseId: number, entreprise: { raisonSociale: string; enteteTexte?: string | null; adresse: string | null; telephone: string | null; email: string | null; ifu: string | null; rccm: string | null }): Promise<Buffer> {
  const l = construireLettreDpx(d);
  const { doc, fin } = nouveauDocument(`Lettre de soumission ${d.numeroDao}`, entreprise.raisonSociale, enteteEntreprise(entrepriseId, entreprise.raisonSociale, entreprise.enteteTexte), piedEntreprise(entreprise));
  const gauche = doc.page.margins.left + 15;
  const largeur = doc.page.width - doc.page.margins.left - doc.page.margins.right - 30;
  doc.moveDown(0.5).font('Helvetica-Bold').fontSize(13).text(l.titre, { align: 'center', underline: true });
  doc.moveDown(0.8).font('Helvetica').fontSize(10).text(l.date, gauche, doc.y);
  doc.moveDown(0.4).text(l.attention, gauche, doc.y, { width: largeur });
  doc.moveDown(0.4).font('Helvetica-Bold').text(l.reference, gauche, doc.y);
  doc.moveDown(0.6).font('Helvetica').text(l.introduction, gauche, doc.y);
  for (const a of l.alineas) {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 40) doc.addPage();
    doc.moveDown(0.4).font('Helvetica').fontSize(10).text(`${a.lettre})`, gauche, doc.y, { continued: false, width: 18 });
    doc.moveUp().text(a.texte, gauche + 18, doc.y, { width: largeur - 18, align: 'justify' });
  }
  doc.moveDown(1);
  for (const s of l.signature) {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 30) doc.addPage();
    // Valeur vide (signature) : libellé seul, puis la place de la signature et du cachet
    if (!s.valeur) { doc.moveDown(0.6).font('Helvetica').fontSize(10).text(`${s.libelle} :`, gauche, doc.y); doc.moveDown(2.5); continue; }
    doc.moveDown(0.6).font('Helvetica').fontSize(10).text(`${s.libelle} : `, gauche, doc.y, { continued: true }).font('Helvetica-Bold').text(s.valeur);
  }
  doc.end();
  return fin;
}
