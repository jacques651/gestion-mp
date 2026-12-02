// Partie 5 du manuel · Lettre de soumission d'un marché enregistré
// 1. rassemble marché + lignes + entreprise ; 2. calcule HT / TVA / TTC ; 3. construit le texte du modèle ; 4. met en page (pdfkit).
import { genererLettreDaoPdf } from '@backend/services/lettre-dao.service';
import PDFDocument from 'pdfkit';
import { eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { utilisateurs } from '@backend/db/schema';
import { construireLettrePartie5, preparerLettrePartie5, type LettrePartie5 } from '@domain/utils/lettrePartie5';
import { getMarcheById } from '@backend/services/marche.service';
import { listerLignes } from '@backend/services/lignes.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { cheminLogo } from '@backend/services/logo.service';
import { rendreLettreDpx } from '@backend/services/offre-financiere.service';

export interface OptionsLettre {
  utilisateurId: number;
  validiteJours?: number;
  estFinancementExterieur?: boolean;
  lieu?: string;
  /** Partie 5 · Signataire saisi dans le formulaire (sinon : nom de l'utilisateur et qualité de la fiche entreprise) */
  signataireNom?: string;
  qualiteSignataire?: string;
  /** Étape 2 · Modèle : « DPX » (alinéas a à n), « MANUEL » (Partie 5) ; par défaut selon le numéro (DPX → demande de prix). */
  modele?: 'AUTO' | 'MANUEL' | 'DPX';
  /** Étape 2 · Rabais et additifs (sinon « NÉANT »), date de la lettre (AAAA-MM-JJ, sinon aujourd'hui). */
  rabais?: string;
  additifs?: string;
  date?: string;
}

export type ResultatLettre =
  | { ok: true; pdf: Buffer; totalHT: number; tva: number; totalTTC: number }
  | { ok: false; statut: 404 | 400; erreur: string; code?: 'SANS_MODELE'; totalHT?: number; tva?: number; totalTTC?: number };

export async function genererLettreSoumission(marcheId: number, entrepriseId: number, o: OptionsLettre): Promise<ResultatLettre> {
  const detail = await getMarcheById(marcheId, entrepriseId);
  if (!detail) return { ok: false, statut: 404, erreur: 'Marché introuvable.' };
  const entreprise = await getEntreprise(entrepriseId);
  if (!entreprise) return { ok: false, statut: 404, erreur: 'Entreprise introuvable.' };
  // Inscription simplifiée : l'IFU, facultatif à l'inscription, est obligatoire pour la lettre de soumission
  if (!entreprise.ifu) return { ok: false, statut: 400, erreur: 'Renseignez l’IFU de votre entreprise dans « Fiche de l’entreprise » avant de générer la lettre de soumission.' };

  // Partie 5 · Même préparation que l'aperçu à l'écran (preparerLettrePartie5) : montants, signataire, validité, lieu
  const lignes = await listerLignes(marcheId);
  const [u] = await db.select({ nom: utilisateurs.nom }).from(utilisateurs).where(eq(utilisateurs.id, o.utilisateurId));
  const m = detail.marche;
  const donnees = preparerLettrePartie5(entreprise, m, lignes.map((l) => l.totalHT), o, u?.nom ?? null);
  const { totalHT, tva, totalTTC } = donnees;
  if (totalHT <= 0) return { ok: false, statut: 400, erreur: "Ajoutez au moins une ligne à l'offre financière avant de générer la lettre." };
  // Conformité au DAO : par défaut, la lettre suit le modèle du DAO du dossier (ou du DAO type), champs entre crochets remplis
  if (!o.modele || o.modele === 'AUTO') {
    const dao = await genererLettreDaoPdf(marcheId, entrepriseId, o.date);
    if (dao) return { ok: true, pdf: dao, totalHT, tva, totalTTC };
    // Aucune lettre hors du modèle du DAO
    return { ok: false, statut: 400, code: 'SANS_MODELE', totalHT, tva, totalTTC, erreur: 'Le modèle de lettre de soumission du DAO n’est pas disponible : joignez le DAO du dossier, ou copiez sa lettre (page Lettre, « Lettre conforme au modèle du DAO »).' };
  }
  // Étape 2 · Demande de prix : modèle des dossiers réels (alinéas a à n, montants HT et TTC en lettres)
  const modele = o.modele === 'MANUEL' || o.modele === 'DPX' ? o.modele : /^DPX\b/i.test(m.numeroDao.trim()) ? 'DPX' : 'MANUEL';
  if (modele === 'DPX') {
    const pdf = await rendreLettreDpx({
      date: o.date && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : new Date().toISOString().slice(0, 10),
      autorite: m.autoriteContractante, numeroDao: m.numeroDao, objet: m.objetMarche, lot: m.lot,
      totalHT, totalTTC, rabais: o.rabais ?? null, additifs: o.additifs ?? null,
      soumissionnaire: entreprise.raisonSociale, signataire: donnees.signataireNom, qualite: donnees.entreprise.qualiteSignataire,
    }, entrepriseId, entreprise);
    return { ok: true, pdf, totalHT, tva, totalTTC };
  }
  const texte = construireLettrePartie5(donnees);
  return { ok: true, pdf: await rendrePdf(texte, entreprise.raisonSociale, m.numeroDao, cheminLogo(entrepriseId), entreprise.enteteTexte?.trim() || null), totalHT, tva, totalTTC };
}

/** Partie 5 du manuel · Mise en page A4 (Helvetica intégrée, une page). */
function rendrePdf(l: LettrePartie5, auteur: string, numeroDao: string, logo: string | null = null, enteteTexte: string | null = null): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 50, bottom: 45, left: 62, right: 62 },
      info: { Title: `Lettre de soumission ${numeroDao}`, Author: auteur } });
    const morceaux: Buffer[] = [];
    doc.on('data', (c: Buffer) => morceaux.push(c));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
    doc.on('error', reject);

    const gauche = doc.page.margins.left;
    const largeur = doc.page.width - gauche - doc.page.margins.right;
    const TAILLE = 10.5;
    const ligneEtiquetee = (libelle: string | null, valeur: string, gras = false) => {
      doc.fontSize(TAILLE);
      if (libelle) doc.font('Helvetica-Bold').text(`${libelle} : `, { continued: true }).font('Helvetica').text(valeur);
      else doc.font(gras ? 'Helvetica-Bold' : 'Helvetica').text(valeur);
    };

    // Papier en-tête de l'entreprise (Nom, Adresse, Téléphone, Email, IFU) + filet
    const [nom, ...coordonnees] = l.entete;
    // Partie 5 · Logo de l'entreprise à droite de l'en-tête (le texte s'arrête avant le logo)
    const LOGO = { largeur: 95, hauteur: 55 };
    const largeurEntete = logo ? largeur - LOGO.largeur - 12 : largeur;
    const hautEntete = doc.y;
    if (logo) {
      try { doc.image(logo, gauche + largeur - LOGO.largeur, hautEntete, { fit: [LOGO.largeur, LOGO.hauteur], align: 'right' }); } catch { /* image illisible : lettre sans logo */ }
    }
    doc.font('Helvetica-Bold').fontSize(13).text(nom.valeur.toUpperCase(), gauche, hautEntete, { width: largeurEntete });
    doc.fontSize(9.5);
    for (const c of coordonnees) doc.font('Helvetica-Bold').text(`${c.libelle} : `, { continued: true, width: largeurEntete }).font('Helvetica').text(c.valeur, { width: largeurEntete });
    // Partie 4 · Texte d'en-tête personnalisé, sous les coordonnées
    if (enteteTexte) doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#475569').text(enteteTexte, { width: largeurEntete }).fillColor('black');
    if (logo) doc.y = Math.max(doc.y, hautEntete + LOGO.hauteur);
    doc.moveDown(0.4);
    doc.moveTo(gauche, doc.y).lineTo(gauche + largeur, doc.y).lineWidth(0.8).strokeColor('#0f766e').stroke();
    doc.strokeColor('black').moveDown(1);

    // Destinataire et date
    for (const d of l.destinataire) ligneEtiquetee(d.libelle, d.valeur);
    doc.moveDown(0.9);

    // Objet
    doc.fontSize(TAILLE).font('Helvetica-Bold').text('Objet : ', { continued: true })
      .font('Helvetica').text(l.objet.replace(/^Objet : /, ''), { width: largeur, align: 'justify' });
    doc.moveDown(0.9);

    doc.text(l.appel).moveDown(0.7);

    // Les 6 points du modèle
    // Point 2 : sous-lignes « - En chiffres » / « - En toutes lettres » en retrait, alignées à gauche
    const RETRAIT = 16;
    for (const p of l.points) {
      const [premiere, ...sousLignes] = p.split('\n');
      doc.font('Helvetica').fontSize(TAILLE).text(premiere, gauche, doc.y, { width: largeur, align: 'justify', lineGap: 1.2 });
      for (const sl of sousLignes) {
        doc.text(sl.trim(), gauche + RETRAIT, doc.y, { width: largeur - RETRAIT, align: 'left', lineGap: 1.2 });
      }
      doc.x = gauche;
      doc.moveDown(0.55);
    }

    doc.text(l.formuleFinale, { width: largeur, align: 'justify' }).moveDown(1);
    doc.text(l.faitA).moveDown(1);

    // Signature
    const [titre, identite, cachet] = l.signature;
    doc.font('Helvetica-Bold').text(titre);
    doc.font('Helvetica').text(identite);
    doc.moveDown(0.3).fontSize(9).fillColor('#475569').text(cachet);

    doc.end();
  });
}
