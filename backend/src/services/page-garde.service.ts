// Partie 10 du manuel (Checklist) · Page de garde du dossier : réglages par marché et PDF (une page A4)
import { eq } from 'drizzle-orm';
import PDFDocument from 'pdfkit';
import { modelePageDeGardeDao, pageDeGardeParDefaut, type MentionPageDeGarde, type PageDeGarde } from '@domain/entities';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';
import { db } from '@backend/db/index';
import { marches, pagesDeGarde } from '@backend/db/schema';
import { getMarcheById } from '@backend/services/marche.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { dessinerEntete, enteteEntreprise } from '@backend/services/entete.service';

/** Réglages enregistrés, sinon valeurs par défaut ; null si le marché n'appartient pas à l'entreprise. */
export async function lirePageDeGarde(marcheId: number, entrepriseId: number): Promise<PageDeGarde | null> {
  const d = await getMarcheById(marcheId, entrepriseId);
  if (!d) return null;
  const [l] = await db.select().from(pagesDeGarde).where(eq(pagesDeGarde.marcheId, marcheId));
  return l ? { marcheId, titre: l.titre, sousTitre: l.sousTitre, avecLogo: l.avecLogo } : pageDeGardeParDefaut(d.marche);
}

export async function enregistrerPageDeGarde(marcheId: number, entrepriseId: number, p: Omit<PageDeGarde, 'marcheId'>): Promise<PageDeGarde | null> {
  if (!(await getMarcheById(marcheId, entrepriseId))) return null;
  const v = { titre: p.titre.trim(), sousTitre: p.sousTitre.trim(), avecLogo: p.avecLogo ?? true };
  await db.insert(pagesDeGarde).values({ marcheId, ...v }).onConflictDoUpdate({ target: pagesDeGarde.marcheId, set: v });
  return { marcheId, ...v };
}

/** PDF de la page de garde pour une enveloppe (mention), avec ou sans logo. */
// Étape 4 · « modeleDao » : sans réglages enregistrés, titre et sous-titre du modèle du DAO (« RÉPONSE AU DOSSIER… »)
export async function genererPageDeGarde(marcheId: number, entrepriseId: number, mention: MentionPageDeGarde, modeleDao = false): Promise<Buffer | null> {
  const d = await getMarcheById(marcheId, entrepriseId);
  let reglages = await lirePageDeGarde(marcheId, entrepriseId);
  if (modeleDao && reglages && d && !(await db.select().from(pagesDeGarde).where(eq(pagesDeGarde.marcheId, marcheId))).length) reglages = { ...reglages, ...modelePageDeGardeDao(d.marche) };
  const entreprise = await getEntreprise(entrepriseId);
  if (!d || !reglages || !entreprise) return null;
  const m = d.marche;
  const [pr] = await db.select({ p: marches.profilDao }).from(marches).where(eq(marches.id, marcheId));
  let enveloppe: string | null = null; let depot: string | null = null;
  try { const p = JSON.parse(pr?.p ?? 'null'); enveloppe = p?.mentionEnveloppe?.valeur ?? null; depot = (p?.adresseDepot?.valeur ?? '').slice(0, 220) || null; } catch { /* profil illisible */ }
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 60, left: 60, right: 60 }, info: { Title: `Page de garde ${m.numeroDao}`, Author: entreprise.raisonSociale } });
    const morceaux: Buffer[] = [];
    doc.on('data', (c: Buffer) => morceaux.push(c));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
    doc.on('error', reject);
    const gauche = doc.page.margins.left;
    const largeur = doc.page.width - gauche - doc.page.margins.right;
    const VERT = '#0f766e';
    // Cadre décoratif
    doc.rect(30, 30, doc.page.width - 60, doc.page.height - 60).lineWidth(2).strokeColor(VERT).stroke();
    // Partie 4 · En-tête personnalisé (logo + texte de l'entreprise) en haut de page
    doc.y = 45;
    dessinerEntete(doc, enteteEntreprise(entrepriseId, entreprise.raisonSociale, entreprise.enteteTexte, reglages.avecLogo), VERT);
    // Autorité contractante
    doc.font('Helvetica-Bold').fontSize(11).fillColor('black').text(m.autoriteContractante.replace(/\s+/g, ' ').toUpperCase(), gauche, doc.y + 10, { width: largeur, align: 'center' });
    // Titre, référence, sous-titre (objet)
    doc.font('Helvetica-Bold').fontSize(18).fillColor(VERT).text(reglages.titre, gauche, doc.y + 35, { width: largeur, align: 'center' });
    doc.moveDown(0.6).font('Helvetica').fontSize(12).fillColor('#334155').text(`Référence : ${m.numeroDao.replace(/\s+/g, ' ')}`, { width: largeur, align: 'center' });
    if (reglages.sousTitre) doc.moveDown(1).font('Helvetica-Bold').fontSize(12.5).fillColor('black').text(reglages.sousTitre, { width: largeur, align: 'center' });
    // Partie 4 · Lot et source de financement repris du DAO importé
    doc.font('Helvetica').fontSize(11).fillColor('black');
    if (m.lot) doc.moveDown(0.8).font('Helvetica-Bold').text(m.lot.replace(/\s+/g, ' ').toUpperCase(), { width: largeur, align: 'center' });
    if (m.sourceFinancement) doc.moveDown(0.5).font('Helvetica').text(`Financement : ${m.sourceFinancement.replace(/\s+/g, ' ')}`, { width: largeur, align: 'center' });
    // Mention de l'enveloppe, encadrée
    const yMention = Math.max(doc.y + 50, 470);
    doc.rect(gauche + 60, yMention, largeur - 120, 54).fill(VERT);
    doc.font('Helvetica-Bold').fontSize(22).fillColor('white').text(mention, gauche + 60, yMention + 16, { width: largeur - 120, align: 'center' });
    // Profil du DAO (IC 15.8) : identification imposée pour l'enveloppe et adresse de dépôt
    if (modeleDao && enveloppe) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#b91c1c').text(enveloppe, gauche + 20, yMention + 66, { width: largeur - 40, align: 'center' });
      if (depot) doc.moveDown(0.3).font('Helvetica').fontSize(8.5).fillColor('#334155').text(`Dépôt : ${depot}`, { width: largeur - 40, align: 'center' });
    }
    // Soumissionnaire et date limite
    doc.fillColor('black').font('Helvetica').fontSize(11);
    const bas = doc.page.height - 200;
    doc.text('Soumissionnaire :', gauche, bas, { width: largeur, align: 'center' });
    doc.font('Helvetica-Bold').fontSize(14).text(entreprise.raisonSociale.toUpperCase(), { width: largeur, align: 'center' });
    doc.font('Helvetica').fontSize(10).text([entreprise.adresse, entreprise.telephone, entreprise.email].filter(Boolean).join(' · ') || ' ', { width: largeur, align: 'center' });
    doc.text(`IFU : ${entreprise.ifu}${entreprise.rccm ? ` · RCCM : ${entreprise.rccm}` : ''}`, { width: largeur, align: 'center' });
    if (m.dateLimiteDepot) doc.moveDown(1).fontSize(10).fillColor('#475569').text(`Date limite de dépôt : ${dateEnFrancais(m.dateLimiteDepot.slice(0, 10))}`, { width: largeur, align: 'center' });
    doc.end();
  });
}
