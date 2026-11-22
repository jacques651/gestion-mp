// Partie 5 · Génération de la lettre de soumission au format PDF (pdfkit, police Helvetica intégrée)
import PDFDocument from 'pdfkit';
import type { LettreData } from '@domain/entities';
import { calculerTTC } from '@domain/rules/fiscalite.rules';
import { nombreEnLettres, formaterMontant } from '@domain/utils/nombreEnLettres';
import { CHAMP_VIDE, dateEnFrancais } from '@domain/utils/lettrePartie5';

export { nombreEnLettres };

const fcfa = (n: number) => `${formaterMontant(n)} FCFA`;

// Partie 21.2 · Sans Intl : GestionMP.exe n'a pas les données de langue française
function dateLongue(iso: string): string {
  const d = dateEnFrancais(iso);
  return d === CHAMP_VIDE ? iso : d;
}

/** Contrôle des données reçues : renvoie la liste des problèmes (vide si tout est correct). */
export function validerLettre(d: Partial<LettreData>): string[] {
  const p: string[] = [];
  const texte = ['entrepriseNom', 'entrepriseIfu', 'autoriteContractante', 'numeroDao', 'objetMarche', 'signataireNom'] as const;
  for (const k of texte) if (typeof d[k] !== 'string' || !d[k]!.trim()) p.push(k);
  if (typeof d.montantHT !== 'number' || !(d.montantHT > 0)) p.push('montantHT');
  if (d.regime !== 'RNI' && d.regime !== 'CSI') p.push('regime');
  if (typeof d.validiteJours !== 'number' || !(d.validiteJours > 0)) p.push('validiteJours');
  if (typeof d.montantCaution !== 'number' || d.montantCaution < 0) p.push('montantCaution');
  return p;
}

export function genererLettrePDF(d: LettreData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 60, left: 70, right: 70 },
      info: { Title: `Lettre de soumission ${d.numeroDao}`, Author: d.entrepriseNom } });
    const morceaux: Buffer[] = [];
    doc.on('data', (c: Buffer) => morceaux.push(c));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
    doc.on('error', reject);

    const largeur = doc.page.width - 140;
    const montantTTC = calculerTTC(d.montantHT, d.regime, d.estFinancementExterieur);
    const tva = montantTTC - d.montantHT;
    // Bloc aligné à droite (destinataire, signature) : position et largeur fixes, retour à la ligne correct
    const gauche = doc.page.margins.left;
    const xDroite = gauche + 250;
    const largeurDroite = largeur - 250;
    const aDroite = (texte: string, police = 'Helvetica') => {
      if (texte) doc.font(police).text(texte, xDroite, doc.y, { width: largeurDroite });
      doc.x = gauche;
    };
    const para = (texte: string) => doc.font('Helvetica').fontSize(11).text(texte, { align: 'justify', width: largeur }).moveDown(0.8);

    // En-tête : entreprise
    doc.font('Helvetica-Bold').fontSize(12).text(d.entrepriseNom.toUpperCase());
    doc.font('Helvetica').fontSize(10)
      .text(d.entrepriseAdresse || '')
      .text(`IFU : ${d.entrepriseIfu}`)
      .text(d.entrepriseTelephone ? `Tél. : ${d.entrepriseTelephone}` : '');
    doc.moveDown(1.5);

    // Lieu et date
    doc.fontSize(11).text(`${d.lieu || 'Ouagadougou'}, le ${dateLongue(d.dateDepot)}`, { align: 'right' });
    doc.moveDown(1.5);

    // Destinataire
    aDroite('À');
    aDroite(`Monsieur le Président de la Commission d'attribution des marchés`, 'Helvetica-Bold');
    aDroite(d.autoriteContractante);
    doc.moveDown(1.5);

    // Objet
    doc.font('Helvetica-Bold').text('Objet : ', { continued: true })
      .font('Helvetica').text(`Soumission pour l'Appel d'Offres ${d.numeroDao} relatif à ${d.objetMarche}.`, { width: largeur });
    doc.moveDown(1.2);

    doc.text('Monsieur le Président,').moveDown(0.8);

    // 1. Réception du DAO et engagement
    para(`Après avoir examiné le Dossier d'Appel d'Offres ${d.numeroDao}, y compris ses additifs éventuels, dont nous accusons réception, nous, soussignés, ${d.entrepriseNom}, nous engageons à exécuter le marché relatif à ${d.objetMarche}, conformément audit dossier.`);

    // 2. Montant
    const ligneTva = tva > 0
      ? `TVA (18 %) : ${fcfa(tva)}, soit un montant toutes taxes comprises (TTC) de ${fcfa(montantTTC)}`
      : `montant TTC de ${fcfa(montantTTC)} (${d.estFinancementExterieur ? 'exonération de TVA, financement extérieur' : 'TVA non applicable, régime CSI'})`;
    para(`Le montant de notre offre s'élève à ${fcfa(d.montantHT)} hors taxes (HT) ; ${ligneTva}, arrêté à la somme de : ${nombreEnLettres(montantTTC).toUpperCase()} FRANCS CFA TTC. En cas de discordance, le montant en lettres prévaut sur le montant en chiffres.`);

    // 3. Acceptation des clauses
    para(`Nous acceptons sans réserve l'ensemble des clauses et conditions du Dossier d'Appel d'Offres, notamment le Cahier des Clauses Administratives Générales et Particulières et les spécifications techniques.`);

    // 4. Validité
    para(`Notre offre demeure valable pendant une durée de ${d.validiteJours} jours à compter de la date limite de dépôt des offres ; elle nous engage et pourra être acceptée à tout moment avant l'expiration de cette période.`);

    // 5. Caution
    para(`Conformément aux dispositions du Dossier d'Appel d'Offres, nous joignons à la présente une garantie de soumission d'un montant de ${fcfa(d.montantCaution)} (${nombreEnLettres(d.montantCaution).toLowerCase()} francs CFA), délivrée par ${d.banqueCaution || '[banque ou assurance]'}.`);

    // 6. Certification sur l'honneur
    para(`Nous certifions sur l'honneur que notre entreprise ne fait l'objet d'aucune mesure de suspension ou d'exclusion prononcée par l'Autorité de Régulation de la Commande Publique (ARCOP), et qu'elle n'est pas en situation de conflit d'intérêts au regard du présent marché.`);

    para(`Veuillez agréer, Monsieur le Président, l'expression de notre haute considération.`);

    // Signature
    doc.moveDown(1.5);
    aDroite(d.signataireNom, 'Helvetica-Bold');
    aDroite(d.signataireQualite);
    doc.moveDown(0.5).fontSize(9).fillColor('#64748b');
    aDroite('(Signature et cachet)');

    doc.end();
  });
}
