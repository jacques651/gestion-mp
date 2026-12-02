// Documents rédigés par l'entreprise, générés dynamiquement : engagement de déontologie, procuration,
// méthodologie d'exécution et planning d'exécution (Gantt sur le délai du DAO)
import PDFDocument from 'pdfkit';
import { structurerDqe } from '@domain/rules/dqe.rules';
import { construireEngagement, construireMethodologie, construireMobilisation, construireProcuration, planifier, type TacheGantt } from '@domain/utils/documents-entreprise';
import { lieuEtDate, referenceDossier } from '@domain/utils/formulaires';
import { echellePlanning } from '@domain/utils/planning';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { getMarcheById } from '@backend/services/marche.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { listerLignes } from '@backend/services/lignes.service';
import { donneesFormulaires, rendreFormulaires, type OptionsFormulaires } from '@backend/services/formulaires.service';
import { construireDeterminationPrix, construireListeFournitures, construirePresentation, construireProforma } from '@domain/utils/documents-projet';
import { montantsLettre } from '@domain/utils/lettrePartie5';
import { listerExperts } from '@backend/services/experts.service';
import { listerMateriels } from '@backend/services/references.service';
import { genererAccordGroupement, getGroupementDuMarche } from '@backend/services/groupement.service';
import { eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { entreprises } from '@backend/db/schema';
import { construireTexteType, lireTextesTypes, type CodeTexte } from '@domain/utils/textes-types';
import { dessinerEntete, dessinerPied, enteteEntreprise, piedEntreprise } from '@backend/services/entete.service';

export const DOCUMENTS_GENERES = ['ENGAGEMENT_DEONTOLOGIE', 'PROCURATION', 'METHODOLOGIE', 'PLANNING',
  // Dossier modèle · textes types : organisation des travaux sur le site, méthodologie ESSS
  'ORGANISATION_TRAVAUX', 'METHODOLOGIE_ESSS',
  // DAO type · formulaire de proposition technique « Programme/Calendrier de mobilisation »
  'MOBILISATION',
  // Projet · présentation, accord de groupement, détermination des prix, pro forma, liste des fournitures
  'PRESENTATION', 'ACCORD_GROUPEMENT', 'DETERMINATION_PRIX', 'PROFORMA', 'LISTE_FOURNITURES'] as const;
export type DocumentGenere = (typeof DOCUMENTS_GENERES)[number];

/** Chapitres du DQE du marché (titre et montant), dans l'ordre. */
async function chapitresDuMarche(marcheId: number) {
  const dqe = structurerDqe(await listerLignes(marcheId));
  return dqe.chapitres.map((c, i) => ({ titre: c.titre ?? `Ouvrages${dqe.chapitres.length > 1 ? ` (${i + 1})` : ''}`, montant: c.sousTotal }));
}

/** PDF d'un document généré, ou null si le marché n'existe pas pour l'entreprise. */
export async function genererDocumentPdf(marcheId: number, entrepriseId: number, code: DocumentGenere, o: OptionsFormulaires = {}): Promise<Buffer | null> {
  if (code === 'PLANNING') return genererPlanningPdf(marcheId, entrepriseId, o);
  const d = await donneesFormulaires(marcheId, entrepriseId, o);
  const e = await getEntreprise(entrepriseId);
  const detail = await getMarcheById(marcheId, entrepriseId);
  if (!d || !e || !detail) return null;
  const m = detail.marche;
  if (code === 'ACCORD_GROUPEMENT') {
    // Accord généré par le module Groupements ; null si le marché n'est pas en groupement
    const g = await getGroupementDuMarche(marcheId, entrepriseId);
    return g ? (await genererAccordGroupement(g.id, entrepriseId))?.pdf ?? null : null;
  }
  if (code === 'PRESENTATION') {
    const moyens = { experts: (await listerExperts(entrepriseId)).length, materiels: (await listerMateriels(entrepriseId)).length };
    return rendreFormulaires(entrepriseId, d, [construirePresentation(d, moyens)]);
  }
  if (code === 'DETERMINATION_PRIX' || code === 'PROFORMA' || code === 'LISTE_FOURNITURES') {
    const lignes = await listerLignes(marcheId);
    const f = code === 'DETERMINATION_PRIX' ? construireDeterminationPrix(d, lignes, { epicentre: m.epicentreExecution, utiliserMercuriale: m.utiliserMercuriale !== false })
      : code === 'PROFORMA' ? construireProforma(d, lignes, montantsLettre(lignes.map((l) => l.totalHT), e.regimeImposition, false), `${m.id}/${d.date.slice(0, 4)}`)
        : construireListeFournitures(d, lignes, m.delaiExecutionJours ?? null);
    return rendreFormulaires(entrepriseId, d, [f]);
  }
  // Dossier modèle · méthode de réalisation, organisation des travaux et ESSS : textes types de l'entreprise
  if (code === 'METHODOLOGIE' || code === 'ORGANISATION_TRAVAUX' || code === 'METHODOLOGIE_ESSS') {
    const textes = lireTextesTypes((await db.select({ t: entreprises.textesTypes }).from(entreprises).where(eq(entreprises.id, entrepriseId)))[0]?.t);
    const t: CodeTexte = code === 'METHODOLOGIE' ? 'METHODE' : code === 'ORGANISATION_TRAVAUX' ? 'ORGANISATION' : 'ESSS';
    return rendreFormulaires(entrepriseId, d, [construireTexteType(t, textes[t], d, (await chapitresDuMarche(marcheId)).map((c) => c.titre))]);
  }
  if (code === 'MOBILISATION') return rendreFormulaires(entrepriseId, d, [construireMobilisation(d, m.delaiExecutionJours ?? null)]);
  const f = code === 'ENGAGEMENT_DEONTOLOGIE' ? construireEngagement(d)
    : code === 'PROCURATION' ? construireProcuration({ ...d, mandataireNom: e.mandataireNom, mandataireQualite: e.mandataireQualite })
      : construireMethodologie({ ...d, chapitres: (await chapitresDuMarche(marcheId)).map((c) => c.titre), delaiJours: detail.marche.delaiExecutionJours ?? null });
  return rendreFormulaires(entrepriseId, d, [f]);
}

/** Planning : A4 paysage, une ligne par chapitre, barres sur une échelle en semaines (ou en mois au-delà de 6 mois). */
export async function genererPlanningPdf(marcheId: number, entrepriseId: number, o: OptionsFormulaires = {}): Promise<Buffer | null> {
  const d = await donneesFormulaires(marcheId, entrepriseId, o);
  const e = await getEntreprise(entrepriseId);
  const detail = await getMarcheById(marcheId, entrepriseId);
  if (!d || !e || !detail) return null;
  const delai = detail.marche.delaiExecutionJours ?? 0;
  const chapitres = await chapitresDuMarche(marcheId);
  const taches: TacheGantt[] = planifier(chapitres, delai);
  return new Promise((ok, ko) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margins: { top: 30, bottom: 60, left: 40, right: 40 }, info: { Title: `Planning ${d.marche.numeroDao}`, Author: e.raisonSociale } });
    const m: Buffer[] = [];
    doc.on('data', (c: Buffer) => m.push(c)); doc.on('end', () => ok(Buffer.concat(m))); doc.on('error', ko);
    const pied = piedEntreprise(e);
    const entete = enteteEntreprise(entrepriseId, e.raisonSociale, e.enteteTexte);
    doc.on('pageAdded', () => { dessinerPied(doc, pied); dessinerEntete(doc, entete); });
    dessinerPied(doc, pied);
    dessinerEntete(doc, entete);
    const gauche = doc.page.margins.left;
    const largeur = doc.page.width - gauche - doc.page.margins.right;
    doc.font('Helvetica').fontSize(9).text(lieuEtDate(d.lieu, d.date), gauche, doc.y, { width: largeur, align: 'right' });
    doc.moveDown(0.3).font('Helvetica-Bold').fontSize(9).text(referenceDossier(d.marche), { width: largeur });
    doc.moveDown(0.5).fontSize(12).text(`PLANNING D’EXÉCUTION${delai ? ` · DÉLAI : ${delai} JOURS` : ''}`, { width: largeur, align: 'center', underline: true });
    // Planning · période réelle si la date de démarrage est connue (fin = démarrage + délai)
    const echelle = echellePlanning(Math.max(1, delai), detail.marche.dateDemarrage);
    if (delai && echelle.periode) doc.moveDown(0.3).font('Helvetica').fontSize(10).text(`Période d’exécution : ${echelle.periode}`, { width: largeur, align: 'center' });
    else if (delai && echelle.demarrageManquant) doc.moveDown(0.3).font('Helvetica-Oblique').fontSize(9).fillColor('#b45309').text('Date de démarrage à préciser (Détail marché) pour situer ce délai court dans le calendrier.', { width: largeur, align: 'center' }).fillColor('black');
    doc.moveDown(0.6);
    if (!taches.length) {
      doc.font('Helvetica').fontSize(11).text(delai ? 'Aucune ligne dans l’offre financière : planning impossible.' : 'Délai d’exécution inconnu : saisissez-le sur le Détail marché (paramètres de prix).', { width: largeur, align: 'center' });
      doc.end();
      return;
    }
    // Échelle : jours jusqu'à 31 jours, semaines jusqu'à 26 semaines, sinon mois (dates réelles si le démarrage est connu)
    const pas = echelle.pas;
    const nbCol = echelle.colonnes.length;
    const colTitre = largeur * 0.34;
    const colMontant = largeur * 0.1;
    const xGrille = gauche + colTitre + colMontant;
    const lCol = (largeur - colTitre - colMontant) / nbCol;
    const hLigne = 18;
    const hEntete = echelle.colonnes.some((c) => c.date) ? 26 : hLigne;
    let y = doc.y;
    const cadre = (x: number, w: number, h: number, fond?: string) => { if (fond) doc.rect(x, y, w, h).fill(fond).fillColor('black'); doc.lineWidth(0.4).rect(x, y, w, h).stroke(); };
    // En-tête de la grille
    cadre(gauche, colTitre, hEntete, '#e5e7eb'); cadre(gauche + colTitre, colMontant, hEntete, '#e5e7eb');
    doc.font('Helvetica-Bold').fontSize(8).text('Désignation', gauche + 4, y + 5, { width: colTitre - 8 }).text('Montant HT', gauche + colTitre + 2, y + 5, { width: colMontant - 4, align: 'center' });
    const taillePolice = nbCol > 24 ? 5 : nbCol > 16 ? 6 : 7.5;
    echelle.colonnes.forEach((c, i) => {
      cadre(xGrille + i * lCol, lCol, hEntete, '#e5e7eb');
      doc.font('Helvetica-Bold').fontSize(taillePolice).text(c.libelle, xGrille + i * lCol + 1, y + 4, { width: lCol - 2, align: 'center' });
      // Jours et semaines datés : date (JJ/MM) sous le libellé
      if (c.date) doc.font('Helvetica').fontSize(taillePolice - 0.5).text(c.date, xGrille + i * lCol, y + 14, { width: lCol, align: 'center' });
    });
    y += hEntete;
    const montants = new Map(chapitres.map((c) => [c.titre, c.montant]));
    for (const t of taches) {
      if (y + hLigne > doc.page.height - doc.page.margins.bottom - 60) { doc.addPage(); y = doc.y + 10; }
      cadre(gauche, colTitre, hLigne); cadre(gauche + colTitre, colMontant, hLigne);
      doc.font('Helvetica').fontSize(7.5).text(t.titre, gauche + 4, y + 5, { width: colTitre - 8, height: hLigne - 4, ellipsis: true, lineBreak: false });
      const mt = montants.get(t.titre);
      if (mt !== undefined) doc.text(formaterMontant(mt), gauche + colTitre + 2, y + 5, { width: colMontant - 6, align: 'right' });
      for (let i = 0; i < nbCol; i++) cadre(xGrille + i * lCol, lCol, hLigne);
      const x1 = xGrille + (t.debut / pas) * lCol;
      const x2 = xGrille + (t.fin / pas) * lCol;
      doc.rect(x1, y + 4, Math.max(2, x2 - x1), hLigne - 8).fill(t.phase === 8 ? '#64748b' : '#0f766e').fillColor('black');
      y += hLigne;
    }
    doc.y = y + 10;
    doc.font('Helvetica').fontSize(8).fillColor('#475569').text(`Durée totale : ${delai} jours à compter de l’ordre de service de démarrage${echelle.periode ? `, soit ${echelle.periode.replace(/ \(.*\)$/, '')}` : ''}. Les phases se chevauchent pour tenir le délai ; les corps d’état secondaires sont menés en parallèle.`, gauche, doc.y, { width: largeur }).fillColor('black');
    doc.moveDown(1.2).font('Helvetica-Bold').fontSize(10).text(e.qualiteSignataire?.trim() || 'Le Soumissionnaire', gauche + largeur * 0.6, doc.y, { width: largeur * 0.4, align: 'center' });
    doc.moveDown(2.5).text(e.signataireNom?.trim() || '', gauche + largeur * 0.6, doc.y, { width: largeur * 0.4, align: 'center', underline: true });
    doc.end();
  });
}
