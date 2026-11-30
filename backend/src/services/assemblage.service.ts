// Étape 4 · Dossier final assemblé en un seul PDF par offre (technique, financière), dans l'ordre du dossier papier :
// page de garde (ORIGINAL ou COPIE), sommaire, intercalaires, documents générés et pièces jointes insérées telles quelles.
// Une pièce manquante est remplacée par une page « PIÈCE À JOINDRE » et listée dans le résultat.
import { dateReference } from '@domain/utils/texte';
import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { PDFDocument as PdfLib, StandardFonts, rgb } from 'pdf-lib';
import { eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { piecesDossier } from '@backend/db/schema';
import { LIBELLES_PIECE, TYPES_PIECE } from '@domain/entities';
import { MOIS_FR } from '@domain/utils/lettrePartie5';
import { lotCourt, type CodeFormulaire } from '@domain/utils/formulaires';
import { getMarcheById } from '@backend/services/marche.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { genererPageDeGarde } from '@backend/services/page-garde.service';
import { genererFormulairesPdf } from '@backend/services/formulaires.service';
import { fichierExpert, genererCvPdf, listerExperts, optionsCvExpert } from '@backend/services/experts.service';
import { tableauMaterielMarche } from '@backend/services/references.service';
import { cheminFichier } from '@backend/services/fichiers.service';
import { cheminFichierPiece, listerPieces } from '@backend/services/secop.service';
import { genererLettreSoumission, type OptionsLettre } from '@backend/services/pdf.service';
import { genererBpuPdf, genererDqePdf } from '@backend/services/offre-financiere.service';
import { genererDocumentPdf, type DocumentGenere } from '@backend/services/documents.service';
import { contexteProjet } from '@backend/services/checklist.service';
import { pieceExigee } from '@domain/rules/procedure.rules';

export type Offre = 'TECHNIQUE' | 'FINANCIERE';
export type Exemplaire = 'ORIGINAL' | 'COPIE';

/** Morceau du dossier : un PDF, une image (PNG/JPG), ou une pièce manquante (page « À joindre »). */
type Morceau = { pdf: Buffer } | { image: Buffer; type: 'png' | 'jpg' } | { manque: string };
interface Section { titre: string; morceaux: Morceau[] }

export type ResultatAssemblage = { ok: true; pdf: Buffer; pages: number; manques: string[]; nomFichier: string } | { ok: false; statut: 400 | 404; erreur: string };

const lireFichier = (chemin: string | null): Morceau | null => {
  if (!chemin || !fs.existsSync(chemin)) return null;
  const t = fs.readFileSync(chemin);
  if (t.subarray(0, 5).toString() === '%PDF-') return { pdf: t };
  if (t[0] === 0x89 && t[1] === 0x50) return { image: t, type: 'png' };
  if (t[0] === 0xff && t[1] === 0xd8) return { image: t, type: 'jpg' };
  return null;
};

/** Page pdfkit (A4) : sert aux intercalaires, au sommaire et aux pages « À joindre ». */
function pagePdfkit(dessiner: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
  return new Promise((ok, ko) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 40, bottom: 40, left: 50, right: 50 } });
    const m: Buffer[] = [];
    doc.on('data', (c: Buffer) => m.push(c)); doc.on('end', () => ok(Buffer.concat(m))); doc.on('error', ko);
    dessiner(doc);
    doc.end();
  });
}

interface Habillage { entreprise: string; adresse: string | null; telephone: string | null; pied: string }

/** Petit en-tête en haut à gauche (nom, adresse, téléphone) et pied « AGRIDI SARL · OFFRE TECHNIQUE · SEPTEMBRE 2026 ». */
function habiller(doc: PDFKit.PDFDocument, h: Habillage) {
  doc.font('Helvetica-Bold').fontSize(8.5).text(`ENTREPRISE ${h.entreprise.toUpperCase()}`, 50, 40);
  doc.font('Helvetica').fontSize(8).text([h.adresse, h.telephone ? `Tél : ${h.telephone}` : null].filter(Boolean).join('\n') || ' ');
  const y = doc.page.height - 55;
  const marge = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  doc.font('Helvetica-Bold').fontSize(8).text(h.pied, 50, y, { width: doc.page.width - 100, align: 'center' });
  doc.page.margins.bottom = marge;
}

/** Intercalaire : titre centré dans un bandeau noir, comme les dossiers papier. */
const intercalaire = (titre: string, h: Habillage) => pagePdfkit((doc) => {
  habiller(doc, h);
  const largeur = doc.page.width - 100;
  doc.font('Helvetica-Bold').fontSize(20);
  const hauteur = doc.heightOfString(titre, { width: largeur - 40, align: 'center' }) + 24;
  const y = doc.page.height / 2 - hauteur / 2;
  doc.rect(50, y, largeur, hauteur).fill('#1f2937');
  doc.fillColor('white').text(titre, 70, y + 12, { width: largeur - 40, align: 'center' }).fillColor('black');
});

/** Page tenant la place d'une pièce manquante (le classeur montre ce qu'il reste à insérer). */
const pageManque = (libelle: string, h: Habillage) => pagePdfkit((doc) => {
  habiller(doc, h);
  doc.rect(70, 300, doc.page.width - 140, 160).lineWidth(2).dash(6, { space: 4 }).strokeColor('#c2410c').stroke().undash();
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#c2410c').text('PIÈCE À JOINDRE', 80, 330, { width: doc.page.width - 160, align: 'center' });
  doc.moveDown(0.8).font('Helvetica').fontSize(12).fillColor('black').text(libelle, { width: doc.page.width - 160, align: 'center' });
  doc.moveDown(0.8).fontSize(9).fillColor('#475569').text('Remplacez cette page par la pièce originale (ou sa copie certifiée) avant le dépôt.', { width: doc.page.width - 160, align: 'center' });
});

/** Sommaire : titres des sections et page de début. */
const sommaire = (entrees: { titre: string; page: number }[], h: Habillage) => pagePdfkit((doc) => {
  habiller(doc, h);
  const largeur = doc.page.width - 100;
  doc.rect(150, 120, largeur - 200, 40).fill('#1f2937');
  doc.font('Helvetica-Bold').fontSize(22).fillColor('white').text('SOMMAIRE', 150, 130, { width: largeur - 200, align: 'center' }).fillColor('black');
  let y = 200;
  for (const e of entrees) {
    doc.font('Helvetica-Bold').fontSize(11).text(`- ${e.titre}`, 90, y, { width: largeur - 120, lineBreak: false, continued: false });
    doc.font('Helvetica').text(`p. ${e.page}`, 90, y, { width: largeur - 80, align: 'right' });
    y += 26;
  }
});

/** Assemble les morceaux en un seul PDF (pdf-lib) ; renvoie aussi le nombre de pages de chaque morceau. */
async function fusionner(morceaux: Buffer[][]): Promise<{ doc: PdfLib; pagesParGroupe: number[] }> {
  const doc = await PdfLib.create();
  const pagesParGroupe: number[] = [];
  for (const groupe of morceaux) {
    let n = 0;
    for (const b of groupe) {
      const src = await PdfLib.load(b, { ignoreEncryption: true });
      for (const p of await doc.copyPages(src, src.getPageIndices())) { doc.addPage(p); n++; }
    }
    pagesParGroupe.push(n);
  }
  return { doc, pagesParGroupe };
}

/** Morceau → PDF (image mise sur une page A4 ; PDF illisible ou protégé → page « À joindre »). */
async function versPdf(m: Morceau, h: Habillage, manques: string[]): Promise<Buffer> {
  if ('manque' in m) { manques.push(m.manque); return pageManque(m.manque, h); }
  if ('pdf' in m) {
    // Contrôle complet : chargement ET copie des pages (un PDF tronqué ou sans catalogue échoue ici, jamais à l'assemblage)
    try {
      const src = await PdfLib.load(m.pdf, { ignoreEncryption: true });
      if (!src.getPageCount()) throw new Error('vide');
      await (await PdfLib.create()).copyPages(src, src.getPageIndices());
      return m.pdf;
    } catch { manques.push('Fichier PDF illisible'); return pageManque('Fichier PDF illisible : à remplacer', h); }
  }
  const doc = await PdfLib.create();
  const img = m.type === 'png' ? await doc.embedPng(m.image) : await doc.embedJpg(m.image);
  const page = doc.addPage([595.28, 841.89]);
  const echelle = Math.min(535 / img.width, 780 / img.height, 1.5);
  page.drawImage(img, { x: (595.28 - img.width * echelle) / 2, y: (841.89 - img.height * echelle) / 2, width: img.width * echelle, height: img.height * echelle });
  return Buffer.from(await doc.save());
}

/** Tampon « ORIGINAL » ou « COPIE » en haut à droite de la page de garde. */
async function tamponner(garde: Buffer, exemplaire: Exemplaire): Promise<Buffer> {
  const doc = await PdfLib.load(garde);
  const page = doc.getPage(0);
  const police = await doc.embedFont(StandardFonts.HelveticaBold);
  const { width, height } = page.getSize();
  const taille = 16;
  const l = police.widthOfTextAtSize(exemplaire, taille);
  const couleur = exemplaire === 'ORIGINAL' ? rgb(0.06, 0.46, 0.43) : rgb(0.25, 0.4, 0.75);
  page.drawRectangle({ x: width - l - 70, y: height - 118, width: l + 20, height: 28, borderColor: couleur, borderWidth: 2 });
  page.drawText(exemplaire, { x: width - l - 60, y: height - 109, size: taille, font: police, color: couleur });
  return Buffer.from(await doc.save());
}

export async function assemblerDossier(marcheId: number, entrepriseId: number, offre: Offre, exemplaire: Exemplaire, o: OptionsLettre): Promise<ResultatAssemblage> {
  const detail = await getMarcheById(marcheId, entrepriseId);
  const entreprise = await getEntreprise(entrepriseId);
  if (!detail || !entreprise) return { ok: false, statut: 404, erreur: 'Marché introuvable.' };
  const m = detail.marche;
  const lot = lotCourt(m.lot);
  const suffixe = lot ? ` (${lot})` : '';
  // Mois du pied de page : date du dossier si fournie, sinon aujourd'hui
  const maintenant = o.date && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? new Date(`${o.date}T12:00:00Z`) : new Date();
  const h: Habillage = { entreprise: entreprise.raisonSociale, adresse: entreprise.adresse, telephone: entreprise.telephone,
    pied: `${entreprise.raisonSociale.toUpperCase()}     ${offre === 'TECHNIQUE' ? 'OFFRE TECHNIQUE' : 'OFFRE FINANCIÈRE'}     ${MOIS_FR[maintenant.getUTCMonth()].toUpperCase()} ${maintenant.getUTCFullYear()}` };
  const saisies = await db.select().from(piecesDossier).where(eq(piecesDossier.marcheId, marcheId));
  const saisie = (code: string) => saisies.find((s) => s.code === code);
  const jointe = (code: string, libelle: string): Morceau => {
    const s = saisie(code);
    return (s?.statut === 'JOINTE' && lireFichier(cheminFichier(entrepriseId, s.fichier))) || { manque: libelle };
  };
  const nonExigee = (code: string) => saisie(code)?.statut === 'NON_EXIGEE';
  const formulaires = async (codes: CodeFormulaire[]): Promise<Morceau> => {
    const pdf = await genererFormulairesPdf(marcheId, entrepriseId, codes, { lieu: o.lieu, date: o.date });
    return pdf ? { pdf } : { manque: codes.join(', ') };
  };

  // Projet · pièces exigées selon le type de procédure, la nature du marché et le groupement
  const contexte = await contexteProjet(marcheId, m);
  const exigee = (code: string) => pieceExigee(code, contexte) && !nonExigee(code);
  if (offre === 'FINANCIERE' && contexte.procedure === 'AMI') return { ok: false, statut: 400, erreur: 'Une manifestation d’intérêt (AMI) ne comporte pas d’offre financière.' };
  /** Document généré, ou le fichier de l'entreprise qui le remplace. */
  const document = async (code: DocumentGenere, titre: string): Promise<Morceau> => {
    const s = saisie(code);
    const fichier = s?.statut === 'JOINTE' ? lireFichier(cheminFichier(entrepriseId, s.fichier)) : null;
    if (fichier) return fichier;
    const genere = await genererDocumentPdf(marcheId, entrepriseId, code, { lieu: o.lieu, date: o.date });
    return genere ? { pdf: genere } : { manque: titre };
  };
  const ajouterDocument = async (code: DocumentGenere, titre: string) => { if (exigee(code)) sections.push({ titre, morceaux: [await document(code, titre)] }); };
  const ajouterJointe = (code: string, titre: string, libelle: string) => { if (exigee(code)) sections.push({ titre, morceaux: [jointe(code, libelle)] }); };

  const sections: Section[] = [];
  if (offre === 'TECHNIQUE') {
    // Ordre du schéma de l'offre technique
    ajouterJointe('RECU_ACHAT', `REÇU D’ACHAT DU DOSSIER${suffixe}`, 'Reçu d’achat du DAO');
    await ajouterDocument('PRESENTATION', 'PRÉSENTATION DE L’ENTREPRISE');
    sections.push({ titre: `FORMULAIRE D’IDENTIFICATION DE ${entreprise.raisonSociale.toUpperCase()}`, morceaux: [await formulaires(['RENSEIGNEMENTS', 'QUALIFICATION', 'PLAN_CHARGE', 'MARCHES_RESILIES', 'LITIGES', ...(exigee('PROVENANCE_MATERIAUX') ? ['PROVENANCE_MATERIAUX' as const] : [])])] });
    await ajouterDocument('ACCORD_GROUPEMENT', 'ACCORD DE GROUPEMENT');
    if (exigee('GARANTIE')) sections.push({ titre: `GARANTIE DE SOUMISSION${suffixe}`, morceaux: [await formulaires(['DECLARATION_GARANTIE']), jointe('GARANTIE', 'Garantie de soumission (caution ou déclaration signée)')] });
    if (exigee('LETTRE_SOUMISSION')) {
      const lettre = await genererLettreSoumission(marcheId, entrepriseId, o);
      sections.push({ titre: 'LETTRE DE SOUMISSION', morceaux: [lettre.ok ? { pdf: lettre.pdf } : { manque: `Lettre de soumission (${lettre.erreur})` }] });
    }
    // Procuration : seulement si un mandataire signe à la place du gérant (ou si un fichier est joint)
    if (entreprise.mandataireNom?.trim() || saisie('PROCURATION')?.statut === 'JOINTE') await ajouterDocument('PROCURATION', 'PROCURATION ÉCRITE');
    // Pièces administratives : la pièce SECOP la plus récente valable à la date limite, avec son fichier
    const pieces = await listerPieces(entrepriseId);
    const dateLimite = dateReference(m.dateLimiteDepot);
    const admin: Morceau[] = [];
    for (const t of TYPES_PIECE) {
      const p = pieces.filter((x) => x.typePiece === t && x.dateExpiration >= dateLimite && x.aUnFichier).sort((a, b) => b.dateExpiration.localeCompare(a.dateExpiration))[0];
      admin.push((p && lireFichier(await cheminFichierPiece(p.id, entrepriseId))) || { manque: LIBELLES_PIECE[t] });
    }
    sections.push({ titre: 'PIÈCES ADMINISTRATIVES', morceaux: admin });
    await ajouterDocument('ENGAGEMENT_DEONTOLOGIE', 'ENGAGEMENT À RESPECTER LE CODE D’ÉTHIQUE');
    ajouterJointe('FICHES_TECHNIQUES', 'FICHES TECHNIQUES', 'Fiches techniques des fournitures');
    ajouterJointe('AUTORISATION_FABRICANT', 'AUTORISATION DU FABRICANT', 'Autorisation du fabricant');
    await ajouterDocument('PLANNING', `PLANNING D’EXÉCUTION${suffixe}`);
    await ajouterDocument('METHODOLOGIE', 'MÉTHODOLOGIE D’EXÉCUTION');
    if (exigee('MATERIEL')) {
      const materiel: Morceau[] = [await formulaires(['MATERIEL'])];
      for (const l of (await tableauMaterielMarche(marcheId, entrepriseId))?.lignes ?? []) {
        if (!l.materiel) continue;
        if (!l.materiel.justificatifs.length) materiel.push({ manque: `Justificatif : ${l.materiel.designation}` });
        for (const j of l.materiel.justificatifs) materiel.push(lireFichier(cheminFichier(entrepriseId, j.fichier)) || { manque: `Justificatif : ${l.materiel.designation}` });
      }
      sections.push({ titre: `MATÉRIELS${suffixe}`, morceaux: materiel });
    }
    // Personnel : tableau, puis pour chaque expert son CV au modèle du DAO, son CV d'origine et son diplôme
    const personnel: Morceau[] = [await formulaires(['PERSONNEL'])];
    for (const x of await listerExperts(entrepriseId)) {
      personnel.push({ pdf: await genererCvPdf(x, entreprise.raisonSociale, await optionsCvExpert(x, entreprise)) });
      const cv = lireFichier(cheminFichier(entrepriseId, await fichierExpert(x.id, entrepriseId, 'cv')));
      if (cv) personnel.push(cv);
      personnel.push(lireFichier(cheminFichier(entrepriseId, await fichierExpert(x.id, entrepriseId, 'diplome'))) || { manque: `Diplôme de ${x.nomComplet}` });
    }
    sections.push({ titre: `PERSONNEL${suffixe}`, morceaux: personnel });
    sections.push({ titre: 'MARCHÉS SIMILAIRES', morceaux: [await formulaires(['MARCHES_SIMILAIRES'])] });
    ajouterJointe('CERTIFICAT_VISITE', 'CERTIFICAT DE VISITE DE SITE', 'Certificat de visite de site');
    ajouterJointe('PLANS', 'PLANS', 'Plans');
  } else {
    const options = { lieu: o.lieu, date: o.date, signataireNom: o.signataireNom ?? entreprise.signataireNom, qualiteSignataire: o.qualiteSignataire, estFinancementExterieur: o.estFinancementExterieur };
    const dqe = await genererDqePdf(marcheId, entrepriseId, options);
    const bpu = await genererBpuPdf(marcheId, entrepriseId, options);
    if (!dqe.ok) return dqe;
    if (!bpu.ok) return bpu;
    // Ordre du schéma de l'offre financière
    await ajouterDocument('DETERMINATION_PRIX', 'DÉTERMINATION DES PRIX');
    await ajouterDocument('PROFORMA', 'FACTURE PRO FORMA');
    sections.push({ titre: 'BORDEREAU DES PRIX UNITAIRES', morceaux: [{ pdf: bpu.pdf }] });
    sections.push({ titre: 'BORDEREAU DES PRIX / DEVIS ESTIMATIF', morceaux: [{ pdf: dqe.pdf }] });
    await ajouterDocument('LISTE_FOURNITURES', 'LISTE DES FOURNITURES ET CALENDRIER DE LIVRAISON');
  }

  // Page de garde avec mention de l'offre et tampon de l'exemplaire
  const garde = await genererPageDeGarde(marcheId, entrepriseId, offre === 'TECHNIQUE' ? 'OFFRE TECHNIQUE' : 'OFFRE FINANCIÈRE', true);
  if (!garde) return { ok: false, statut: 404, erreur: 'Marché introuvable.' };
  const manques: string[] = [];
  const groupes: Buffer[][] = [];
  for (const s of sections) {
    const g = [await intercalaire(s.titre, h)];
    for (const mo of s.morceaux) g.push(await versPdf(mo, h, manques));
    groupes.push(g);
  }
  // Pages de début de chaque section : garde (1) + sommaire (1), puis les sections dans l'ordre
  const { pagesParGroupe } = await fusionner(groupes);
  let page = 3;
  const entrees = sections.map((s, i) => { const e = { titre: s.titre, page }; page += pagesParGroupe[i]; return e; });
  const { doc } = await fusionner([[await tamponner(garde, exemplaire), await sommaire(entrees, h)], ...groupes]);
  const pdf = Buffer.from(await doc.save());
  return { ok: true, pdf, pages: doc.getPageCount(), manques, nomFichier: `${offre === 'TECHNIQUE' ? 'Offre_technique' : 'Offre_financiere'}_${exemplaire}_${m.numeroDao.replace(/[^A-Za-z0-9-]+/g, '_')}.pdf` };
}
