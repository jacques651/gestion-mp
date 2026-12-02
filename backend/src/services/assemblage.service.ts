// Étape 4 · Dossier final assemblé en un seul PDF par offre (technique, financière), dans l'ordre du dossier papier :
import { detecterProcedure } from '@domain/rules/procedure.rules';
import { codeRubrique, reordonnerSelonDao } from '@domain/utils/modeles-dao';
import { genererCvDaoPdf, ordreDao as lireOrdreDao } from '@backend/services/modeles-dao.service';
// page de garde (ORIGINAL ou COPIE), sommaire, intercalaires, documents générés et pièces jointes insérées telles quelles.
// Une pièce manquante est remplacée par une page « PIÈCE À JOINDRE » et listée dans le résultat.
import { dateReference } from '@domain/utils/texte';
import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { PDFDocument as PdfLib, StandardFonts, rgb } from 'pdf-lib';
import { eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { piecesDossier } from '@backend/db/schema';
import { LIBELLES_PIECE, PIECES_EXIGEES } from '@domain/entities';
import { MOIS_FR } from '@domain/utils/lettrePartie5';
import { lotCourt, type CodeFormulaire } from '@domain/utils/formulaires';
import { getMarcheById } from '@backend/services/marche.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { genererPageDeGarde } from '@backend/services/page-garde.service';
import { donneesFormulaires, genererFormulairesPdf, rendreFormulaires } from '@backend/services/formulaires.service';
import { construireAttestationTravail, construireDeclarationPersonnel, construireDisponibilite, construireMiseADisposition } from '@domain/utils/pieces-personnel';
import { fichierExpert, genererCvPdf, listerExperts, optionsCvExpert } from '@backend/services/experts.service';
import { tableauMaterielMarche } from '@backend/services/references.service';
import { cheminFichier } from '@backend/services/fichiers.service';
import { cheminFichierPiece, listerPieces } from '@backend/services/secop.service';
import { genererLettreSoumission, type OptionsLettre } from '@backend/services/pdf.service';
import { genererBpuPdf, genererDqePdf } from '@backend/services/offre-financiere.service';
import { genererDocumentPdf, type DocumentGenere } from '@backend/services/documents.service';
import { contexteProjet } from '@backend/services/checklist.service';
import { genererLettreDaoPdf } from '@backend/services/lettre-dao.service';
import { apposerSignature, imagesSignature, type ImagesSignature } from '@backend/services/signature.service';
import { fichesPourDossier, listerPostes } from '@backend/services/controles-technique.service';
import { pieceExigee } from '@domain/rules/procedure.rules';

export type Offre = 'TECHNIQUE' | 'FINANCIERE';
export type Exemplaire = 'ORIGINAL' | 'COPIE';

/** Morceau du dossier : un PDF, une image (PNG/JPG), ou une pièce manquante (page « À joindre »). */
// signer : document généré par l'application, qui reçoit la signature et le cachet (Lot 3)
// emplacement : document externe à insérer à la main à cet endroit (mode « emplacements »), non compté comme manquant
type Morceau = { pdf: Buffer; signer?: boolean } | { image: Buffer; type: 'png' | 'jpg' } | { manque: string } | { emplacement: string };
interface Section { titre: string; morceaux: Morceau[] }

export type ResultatAssemblage = { ok: true; pdf: Buffer; pages: number; manques: string[]; nomFichier: string; sections: string[] } | { ok: false; statut: 400 | 404; erreur: string };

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

interface Habillage { entreprise: string; adresse: string | null; telephone: string | null; pied: string; signature?: ImagesSignature | null }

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

/** Mode « emplacements » : page qui marque où insérer le document externe original lors de l'impression. */
const pageEmplacement = (libelle: string, h: Habillage) => pagePdfkit((doc) => {
  habiller(doc, h);
  doc.rect(70, 300, doc.page.width - 140, 160).lineWidth(2).dash(6, { space: 4 }).strokeColor('#0f766e').stroke().undash();
  doc.font('Helvetica-Bold').fontSize(16).fillColor('#0f766e').text('INSÉRER ICI', 80, 330, { width: doc.page.width - 160, align: 'center' });
  doc.moveDown(0.8).font('Helvetica').fontSize(12).fillColor('black').text(libelle, { width: doc.page.width - 160, align: 'center' });
  doc.moveDown(0.8).fontSize(9).fillColor('#475569').text('Placez ici le document original (ou sa copie certifiée), puis retirez cette page.', { width: doc.page.width - 160, align: 'center' });
});

/** Rubriques administratives (dossier modèle : sommaire en « Pièces administratives » puis « Pièces techniques »). */
const ADMINISTRATIVES = ['RECU_ACHAT', 'GARANTIE', 'CERTIFICAT_VISITE', 'PROCURATION', 'ACCORD_GROUPEMENT', 'ENGAGEMENT_DEONTOLOGIE', 'PIECES_ADMINISTRATIVES', 'LETTRE_SOUMISSION'];

/** Sommaire : coches et page de début, avec intertitres « Pièces administratives » / « Pièces techniques » (offre technique). */
const sommaire = (entrees: { titre: string; page: number }[], h: Habillage, grouper: boolean) => pagePdfkit((doc) => {
  habiller(doc, h);
  const largeur = doc.page.width - 100;
  doc.rect(150, 110, largeur - 200, 40).fill('#1f2937');
  doc.font('Helvetica-Bold').fontSize(22).fillColor('white').text('SOMMAIRE', 150, 120, { width: largeur - 200, align: 'center' }).fillColor('black');
  const admin = (t: string) => ADMINISTRATIVES.includes(codeRubrique(t) ?? '');
  // Ordre du dossier conservé (celui du DAO) : un intertitre à chaque passage administratif ↔ technique
  const lignes = entrees;
  let y = 175;
  let groupe: string | null = null;
  const pas = lignes.length > 22 ? 17 : 22;
  for (const e of lignes) {
    const g = grouper ? (admin(e.titre) ? 'PIÈCES ADMINISTRATIVES' : 'PIÈCES TECHNIQUES') : null;
    if (g && g !== groupe) {
      groupe = g;
      y += 6;
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f766e').text(g, 70, y, { width: largeur - 40 }).fillColor('black');
      y += pas + 2;
    }
    if (y > doc.page.height - 90) { doc.addPage(); habiller(doc, h); y = 80; }
    // Coche dessinée (la police standard n'a pas le caractère ✓)
    doc.lineWidth(1.4).strokeColor('#0f766e').moveTo(90, y + 5).lineTo(94, y + 9).lineTo(101, y + 1).stroke().strokeColor('black').lineWidth(1);
    doc.font('Helvetica').fontSize(10.5).text(e.titre, 108, y, { width: largeur - 158, height: 13, ellipsis: true });
    doc.text(`p. ${e.page}`, 90, y, { width: largeur - 80, align: 'right' });
    y += pas;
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
  if ('emplacement' in m) return pageEmplacement(m.emplacement, h);
  if ('pdf' in m) {
    // Contrôle complet : chargement ET copie des pages (un PDF tronqué ou sans catalogue échoue ici, jamais à l'assemblage)
    try {
      const src = await PdfLib.load(m.pdf, { ignoreEncryption: true });
      if (!src.getPageCount()) throw new Error('vide');
      await (await PdfLib.create()).copyPages(src, src.getPageIndices());
      // Lot 3 · Signature et cachet apposés sur les documents générés (dossier final, donc validé)
      return m.signer && h.signature ? await apposerSignature(m.pdf, h.signature) : m.pdf;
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

/** emplacements : les documents externes (pièces jointes, SECOP, justificatifs) sont remplacés par des pages « INSÉRER ICI ». */
export async function assemblerDossier(marcheId: number, entrepriseId: number, offre: Offre, exemplaire: Exemplaire, o: OptionsLettre, mode: { emplacements?: boolean } = {}): Promise<ResultatAssemblage> {
  const detail = await getMarcheById(marcheId, entrepriseId);
  const entreprise = await getEntreprise(entrepriseId);
  if (!detail || !entreprise) return { ok: false, statut: 404, erreur: 'Marché introuvable.' };
  const m = detail.marche;
  const lot = lotCourt(m.lot);
  const suffixe = lot ? ` (${lot})` : '';
  // Mois du pied de page : date du dossier si fournie, sinon aujourd'hui
  const maintenant = o.date && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? new Date(`${o.date}T12:00:00Z`) : new Date();
  const h: Habillage = { entreprise: entreprise.raisonSociale, adresse: entreprise.adresse, telephone: entreprise.telephone,
    signature: imagesSignature(entrepriseId, entreprise.mandataireNom?.trim() || entreprise.signataireNom || null, maintenant),
    pied: `${entreprise.raisonSociale.toUpperCase()}     ${offre === 'TECHNIQUE' ? 'OFFRE TECHNIQUE' : 'OFFRE FINANCIÈRE'}     ${MOIS_FR[maintenant.getUTCMonth()].toUpperCase()} ${maintenant.getUTCFullYear()}` };
  const saisies = await db.select().from(piecesDossier).where(eq(piecesDossier.marcheId, marcheId));
  const saisie = (code: string) => saisies.find((s) => s.code === code);
  // Document externe : le fichier joint, ou (mode emplacements) la page « INSÉRER ICI »
  const externe = (m: Morceau | null, libelle: string): Morceau => (mode.emplacements ? { emplacement: libelle } : m ?? { manque: libelle });
  const jointe = (code: string, libelle: string): Morceau => {
    const s = saisie(code);
    return externe((s?.statut === 'JOINTE' && lireFichier(cheminFichier(entrepriseId, s.fichier))) || null, libelle);
  };
  const nonExigee = (code: string) => saisie(code)?.statut === 'NON_EXIGEE';
  const formulaires = async (codes: CodeFormulaire[]): Promise<Morceau> => {
    const pdf = await genererFormulairesPdf(marcheId, entrepriseId, codes, { lieu: o.lieu, date: o.date });
    return pdf ? { pdf, signer: true } : { manque: codes.join(', ') };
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
    return genere ? { pdf: genere, signer: true } : { manque: titre };
  };
  const ajouterDocument = async (code: DocumentGenere, titre: string) => { if (exigee(code)) sections.push({ titre, morceaux: [await document(code, titre)] }); };
  const ajouterJointe = (code: string, titre: string, libelle: string) => { if (exigee(code)) sections.push({ titre, morceaux: [jointe(code, libelle)] }); };

  // --- Blocs réutilisés par les deux ordres de dossier ---
  const lettreSoumission = async (): Promise<Morceau> => {
    // Lettre conforme au modèle du DAO si elle existe, sinon la lettre standard
    const lettreDao = await genererLettreDaoPdf(marcheId, entrepriseId, o.date);
    const lettre = lettreDao ? { ok: true as const, pdf: lettreDao } : await genererLettreSoumission(marcheId, entrepriseId, o);
    return lettre.ok ? { pdf: lettre.pdf, signer: true } : { manque: `Lettre de soumission (${lettre.erreur})` };
  };
  const piecesAdministratives = async (): Promise<Morceau[]> => {
    // La pièce SECOP la plus récente valable à la date limite, avec son fichier
    const pieces = await listerPieces(entrepriseId);
    const dateLimite = dateReference(m.dateLimiteDepot);
    const admin: Morceau[] = [];
    for (const t of PIECES_EXIGEES) {
      const p = pieces.filter((x) => x.typePiece === t && x.dateExpiration >= dateLimite && x.aUnFichier).sort((a, b) => b.dateExpiration.localeCompare(a.dateExpiration))[0];
      admin.push(externe((p && lireFichier(await cheminFichierPiece(p.id, entrepriseId))) || null, LIBELLES_PIECE[t]));
    }
    return admin;
  };
  // Dossier modèle · données des attestations (personnel, matériel), lues une fois
  const donnees = await donneesFormulaires(marcheId, entrepriseId, { lieu: o.lieu, date: o.date });
  const attestations = async (f: Parameters<typeof rendreFormulaires>[2], signer = false): Promise<Morceau[]> => (donnees ? [{ pdf: await rendreFormulaires(entrepriseId, donnees, f), signer }] : []);
  const materielAffecte = async (): Promise<Morceau[]> => {
    const materiel: Morceau[] = [await formulaires(['MATERIEL'])];
    for (const l of (await tableauMaterielMarche(marcheId, entrepriseId))?.lignes ?? []) {
      if (!l.materiel) continue;
      // Matériel loué ou mis à disposition : attestation rédigée, à faire signer par le propriétaire
      if (l.materiel.appartenance !== 'PROPRE' && donnees) materiel.push(...await attestations([construireMiseADisposition(donnees, l.materiel)]));
      if (!l.materiel.justificatifs.length) materiel.push(externe(null, `Justificatif : ${l.materiel.designation}`));
      for (const j of l.materiel.justificatifs) materiel.push(externe(lireFichier(cheminFichier(entrepriseId, j.fichier)), `Justificatif : ${l.materiel.designation}`));
    }
    return materiel;
  };
  const personnelAffecte = async (): Promise<Morceau[]> => {
    // Tableau, puis pour chaque expert son CV au modèle du DAO, son CV d'origine et son diplôme
    const personnel: Morceau[] = [await formulaires(['PERSONNEL'])];
    // Lot 6 · Postes exigés par le DAO : seuls les experts affectés, dans l'ordre des postes ; poste non pourvu signalé
    const postes = await listerPostes(marcheId, entrepriseId);
    const tous = await listerExperts(entrepriseId);
    const retenus = postes.length ? [...new Set(postes.map((x) => x.expertId).filter((x): x is number => x !== null))].map((id) => tous.find((x) => x.id === id)!).filter(Boolean) : tous;
    for (const x of postes.filter((p) => !p.expertId)) personnel.push({ manque: `Poste non pourvu : ${x.poste}` });
    for (const x of retenus) {
      // CV au modèle du DAO s'il a été repris, sinon le CV standard « personnel clé »
      const cvDao = await genererCvDaoPdf(marcheId, entrepriseId, x.id, o.date);
      personnel.push({ pdf: cvDao ?? await genererCvPdf(x, entreprise.raisonSociale, await optionsCvExpert(x, entreprise)), signer: !!cvDao });
      const cv = lireFichier(cheminFichier(entrepriseId, await fichierExpert(x.id, entrepriseId, 'cv')));
      if (cv && !mode.emplacements) personnel.push(cv);
      personnel.push(externe(lireFichier(cheminFichier(entrepriseId, await fichierExpert(x.id, entrepriseId, 'diplome'))), `Diplôme de ${x.nomComplet}`));
      // Dossier modèle · attestation de travail (signée par le gérant), déclaration et attestation de disponibilité (signées par l'expert)
      if (donnees) {
        personnel.push(...await attestations([construireAttestationTravail(donnees, x)], true));
        personnel.push(...await attestations([construireDeclarationPersonnel(donnees, x), construireDisponibilite(donnees, x)]));
      }
    }
    return personnel;
  };
  const fichesTechniques = async (): Promise<Morceau[]> => {
    // Lot 6 · Une fiche par fourniture, dans l'ordre de la liste ; page « À joindre » pour chaque fiche manquante
    const fiches = await fichesPourDossier(marcheId, entrepriseId);
    return fiches.length ? fiches.map((f) => externe(lireFichier(f.chemin), `Fiche technique : ${f.designation}`)) : [jointe('FICHES_TECHNIQUES', 'Fiches techniques des fournitures')];
  };
  const bordereaux = async () => {
    const options = { lieu: o.lieu, date: o.date, signataireNom: o.signataireNom ?? entreprise.signataireNom, qualiteSignataire: o.qualiteSignataire, estFinancementExterieur: o.estFinancementExterieur };
    return { dqe: await genererDqePdf(marcheId, entrepriseId, options), bpu: await genererBpuPdf(marcheId, entrepriseId, options) };
  };
  const procurationRequise = () => !!entreprise.mandataireNom?.trim() || saisie('PROCURATION')?.statut === 'JOINTE';

  // Ordre et formulaires établis par le DAO : lu automatiquement la première fois (le DAO est le guide)
  const ordre = await lireOrdreDao(marcheId, entrepriseId, true);
  /** Formulaire facultatif repris seulement si le DAO le demande (DAO non lu : repris) */
  const prevu = (code: string) => !ordre.mentions || ordre.mentions.includes(code);
  const sections: Section[] = [];
  // Demande de prix (DPX) : ordre du dossier type DPX (lettre de soumission dans l'offre financière)
  // Type non renseigné : on se fie au numéro du dossier (ex. « DPX N°2026-003/… »)
  const ordreDpx = (contexte.procedure ?? detecterProcedure(`${m.numeroDao} ${m.objetMarche}`)) === 'DPX';
  if (offre === 'TECHNIQUE' && ordreDpx) {
    ajouterJointe('RECU_ACHAT', `REÇU D’ACHAT DU DOSSIER (QUITTANCE DU TRÉSOR)${suffixe}`, 'Reçu d’achat du dossier (quittance du Trésor)');
    ajouterJointe('GARANTIE', `GARANTIE DE SOUMISSION${suffixe}`, 'Garantie de soumission (caution bancaire)');
    ajouterJointe('CERTIFICAT_VISITE', 'CERTIFICAT DE VISITE DE SITE', 'Certificat de visite de site');
    if (procurationRequise()) await ajouterDocument('PROCURATION', 'PROCURATION ÉCRITE');
    await ajouterDocument('ACCORD_GROUPEMENT', 'ACCORD DE GROUPEMENT');
    await ajouterDocument('ENGAGEMENT_DEONTOLOGIE', 'LETTRE D’ENGAGEMENT ET DE DÉONTOLOGIE');
    for (const [code, titre] of [
      ['RENSEIGNEMENTS', 'FORMULAIRE DE RENSEIGNEMENTS SUR LA SOCIÉTÉ'],
      ['QUALIFICATION', 'FORMULAIRE DE QUALIFICATION'],
      ['DECLARATION_GARANTIE', 'FORMULAIRE DE DÉCLARATION DE GARANTIE DE SOUMISSION'],
      ['MARCHES_RESILIES', 'MARCHÉS RÉSILIÉS AU COURS DES DOUZE (12) DERNIERS MOIS'],
      ['LITIGES', 'RENSEIGNEMENTS SUR LES LITIGES EN COURS IMPLIQUANT L’ENTREPRISE'],
      // Dossier modèle · autres renseignements sur les qualifications
      ['EMPLOI_EN_COURS', 'EMPLOI DU PERSONNEL ET DU MATÉRIEL POUR LES MARCHÉS EN COURS D’EXÉCUTION'],
      ['SOUS_TRAITANCE', 'CONTRATS DE SOUS-TRAITANCE ENVISAGÉS'],
      ['BANQUES', 'RENSEIGNEMENTS SUR LES BANQUES'],
      ['PLAN_CHARGE', 'PLAN DE CHARGE DE L’ENTREPRISE ENTRE LA DATE DE REMISE DES OFFRES ET LES SIX (6) MOIS SUIVANTS'],
      ['PROVENANCE_MATERIAUX', 'FICHE DE PROVENANCE DES MATÉRIAUX À METTRE EN ŒUVRE'],
    ] as const) {
      if (code === 'PROVENANCE_MATERIAUX' && !exigee('PROVENANCE_MATERIAUX')) continue;
      if (!prevu(code)) continue;
      sections.push({ titre, morceaux: [await formulaires([code])] });
    }
    sections.push({ titre: 'PIÈCES ADMINISTRATIVES', morceaux: await piecesAdministratives() });
    // Pièces techniques : références (marchés similaires), agréments et attestations de bonne exécution, fiches techniques
    const techniques: Morceau[] = [await formulaires(['MARCHES_SIMILAIRES'])];
    if (exigee('PIECES_TECHNIQUES')) techniques.push(jointe('PIECES_TECHNIQUES', 'Pièces techniques (agrément, attestations de bonne exécution)'));
    if (exigee('FICHES_TECHNIQUES')) techniques.push(...await fichesTechniques());
    if (exigee('AUTORISATION_FABRICANT')) techniques.push(jointe('AUTORISATION_FABRICANT', 'Autorisation du fabricant'));
    sections.push({ titre: 'PIÈCES TECHNIQUES', morceaux: techniques });
    await ajouterDocument('PLANNING', `PLANNING D’EXÉCUTION${suffixe}`);
    await ajouterDocument('MOBILISATION', `PROGRAMME / CALENDRIER DE MOBILISATION${suffixe}`);
    sections.push({ titre: `PERSONNEL AFFECTÉ POUR LES TRAVAUX${suffixe}`, morceaux: await personnelAffecte() });
    if (exigee('MATERIEL')) sections.push({ titre: `MATÉRIEL AFFECTÉ POUR LES TRAVAUX${suffixe}`, morceaux: await materielAffecte() });
    await ajouterDocument('METHODOLOGIE', 'MÉTHODOLOGIE D’EXÉCUTION');
    // Dossier modèle · organisation des travaux sur le site et méthodologie ESSS
    await ajouterDocument('ORGANISATION_TRAVAUX', 'ORGANISATION DES TRAVAUX SUR LE SITE');
    if (prevu('METHODOLOGIE_ESSS')) await ajouterDocument('METHODOLOGIE_ESSS', 'MÉTHODOLOGIE ENVIRONNEMENT-SANTÉ-SÉCURITÉ SOCIALE (ESSS)');
    ajouterJointe('PLANS', 'PLANS', 'Plans');
  } else if (offre === 'FINANCIERE' && ordreDpx) {
    const { dqe, bpu } = await bordereaux();
    if (!dqe.ok) return dqe;
    if (!bpu.ok) return bpu;
    sections.push({ titre: 'LETTRE DE SOUMISSION', morceaux: [await lettreSoumission()] });
    // DAO type, IC 9.1 : la lettre, puis le bordereau des prix unitaires et le devis estimatif
    sections.push({ titre: `BORDEREAU DES PRIX UNITAIRES${suffixe}`, morceaux: [{ pdf: bpu.pdf, signer: true }] });
    sections.push({ titre: `DEVIS QUANTITATIF ET ESTIMATIF${suffixe}`, morceaux: [{ pdf: dqe.pdf, signer: true }] });
    // Fournitures : pro forma et liste de livraison, si le marché les exige
    await ajouterDocument('PROFORMA', 'FACTURE PRO FORMA');
    await ajouterDocument('LISTE_FOURNITURES', 'LISTE DES FOURNITURES ET CALENDRIER DE LIVRAISON');
  } else if (offre === 'TECHNIQUE') {
    // Ordre du schéma de l'offre technique (autres procédures)
    ajouterJointe('RECU_ACHAT', `REÇU D’ACHAT DU DOSSIER${suffixe}`, 'Reçu d’achat du DAO');
    await ajouterDocument('PRESENTATION', 'PRÉSENTATION DE L’ENTREPRISE');
    sections.push({ titre: `FORMULAIRE D’IDENTIFICATION DE ${entreprise.raisonSociale.toUpperCase()}`, morceaux: [await formulaires([...(['RENSEIGNEMENTS', 'QUALIFICATION', 'PLAN_CHARGE', 'MARCHES_RESILIES', 'LITIGES', 'EMPLOI_EN_COURS', 'SOUS_TRAITANCE', 'BANQUES'] as const).filter((c) => prevu(c)), ...(exigee('PROVENANCE_MATERIAUX') && prevu('PROVENANCE_MATERIAUX') ? ['PROVENANCE_MATERIAUX' as const] : [])])] });
    await ajouterDocument('ACCORD_GROUPEMENT', 'ACCORD DE GROUPEMENT');
    if (exigee('GARANTIE')) sections.push({ titre: `GARANTIE DE SOUMISSION${suffixe}`, morceaux: [await formulaires(['DECLARATION_GARANTIE']), jointe('GARANTIE', 'Garantie de soumission (caution ou déclaration signée)')] });
    if (exigee('LETTRE_SOUMISSION')) sections.push({ titre: 'LETTRE DE SOUMISSION', morceaux: [await lettreSoumission()] });
    if (procurationRequise()) await ajouterDocument('PROCURATION', 'PROCURATION ÉCRITE');
    sections.push({ titre: 'PIÈCES ADMINISTRATIVES', morceaux: await piecesAdministratives() });
    await ajouterDocument('ENGAGEMENT_DEONTOLOGIE', 'ENGAGEMENT À RESPECTER LE CODE D’ÉTHIQUE');
    if (exigee('FICHES_TECHNIQUES')) sections.push({ titre: 'FICHES TECHNIQUES', morceaux: await fichesTechniques() });
    ajouterJointe('AUTORISATION_FABRICANT', 'AUTORISATION DU FABRICANT', 'Autorisation du fabricant');
    await ajouterDocument('PLANNING', `PLANNING D’EXÉCUTION${suffixe}`);
    await ajouterDocument('MOBILISATION', `PROGRAMME / CALENDRIER DE MOBILISATION${suffixe}`);
    await ajouterDocument('METHODOLOGIE', 'MÉTHODOLOGIE D’EXÉCUTION');
    await ajouterDocument('ORGANISATION_TRAVAUX', 'ORGANISATION DES TRAVAUX SUR LE SITE');
    if (prevu('METHODOLOGIE_ESSS')) await ajouterDocument('METHODOLOGIE_ESSS', 'MÉTHODOLOGIE ENVIRONNEMENT-SANTÉ-SÉCURITÉ SOCIALE (ESSS)');
    if (exigee('MATERIEL')) sections.push({ titre: `MATÉRIELS${suffixe}`, morceaux: await materielAffecte() });
    sections.push({ titre: `PERSONNEL${suffixe}`, morceaux: await personnelAffecte() });
    sections.push({ titre: 'MARCHÉS SIMILAIRES', morceaux: [await formulaires(['MARCHES_SIMILAIRES'])] });
    ajouterJointe('CERTIFICAT_VISITE', 'CERTIFICAT DE VISITE DE SITE', 'Certificat de visite de site');
    ajouterJointe('PLANS', 'PLANS', 'Plans');
  } else {
    const { dqe, bpu } = await bordereaux();
    if (!dqe.ok) return dqe;
    if (!bpu.ok) return bpu;
    // Ordre du schéma de l'offre financière
    await ajouterDocument('DETERMINATION_PRIX', 'DÉTERMINATION DES PRIX');
    await ajouterDocument('PROFORMA', 'FACTURE PRO FORMA');
    sections.push({ titre: 'BORDEREAU DES PRIX UNITAIRES', morceaux: [{ pdf: bpu.pdf, signer: true }] });
    sections.push({ titre: 'BORDEREAU DES PRIX / DEVIS ESTIMATIF', morceaux: [{ pdf: dqe.pdf, signer: true }] });
    await ajouterDocument('LISTE_FOURNITURES', 'LISTE DES FOURNITURES ET CALENDRIER DE LIVRAISON');
  }

  // Ordre établi par le DAO (lu dans le dossier ou ajusté) : les rubriques reconnues prennent cet ordre
  const tries = reordonnerSelonDao(sections, (x) => x.titre, offre === 'TECHNIQUE' ? ordre.technique : ordre.financiere);
  sections.splice(0, sections.length, ...tries);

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
  // Sommaire sur une ou plusieurs pages : numéros recalculés selon sa longueur réelle
  const numeroter = (debut: number) => { let page = debut; return sections.map((s, i) => { const e = { titre: s.titre, page }; page += pagesParGroupe[i]; return e; }); };
  let pagesSommaire = 1;
  let som = await sommaire(numeroter(3), h, offre === 'TECHNIQUE');
  const n = (await PdfLib.load(som)).getPageCount();
  if (n !== pagesSommaire) { pagesSommaire = n; som = await sommaire(numeroter(2 + n), h, offre === 'TECHNIQUE'); }
  const { doc } = await fusionner([[await tamponner(garde, exemplaire), som], ...groupes]);
  const pdf = Buffer.from(await doc.save());
  return { ok: true, pdf, pages: doc.getPageCount(), manques, sections: sections.map((x) => x.titre), nomFichier: `${offre === 'TECHNIQUE' ? 'Offre_technique' : 'Offre_financiere'}_${exemplaire}_${m.numeroDao.replace(/[^A-Za-z0-9-]+/g, '_')}.pdf` };
}
