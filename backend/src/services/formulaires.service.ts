// Étape 3 · Formulaires de l'entreprise sur papier en-tête : logo, lieu et date, référence du dossier, titre,
// contenu, bloc de signature (qualité, nom) et pied de page (adresse, IFU, RCCM, comptes bancaires)
import { listerPostes } from '@backend/services/controles-technique.service';
import { trierPourMarche } from '@domain/rules/domaines.rules';
import PDFDocument from 'pdfkit';
import { and, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { marches, piecesDossier } from '@backend/db/schema';
import { CODES_FORMULAIRES, construireFormulaire, lieuEtDate, referenceDossier, type CodeFormulaire, type DonneesFormulaire, type Formulaire } from '@domain/utils/formulaires';
import { getMarcheById } from '@backend/services/marche.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { listerExperts } from '@backend/services/experts.service';
import { listerSimilaires, tableauMaterielMarche } from '@backend/services/references.service';
import { dessinerEntete, dessinerPied, enteteEntreprise, piedEntreprise } from '@backend/services/entete.service';

export interface OptionsFormulaires { lieu?: string; date?: string }

/** Données des formulaires d'un marché de l'entreprise (null si introuvable). */
export async function donneesFormulaires(marcheId: number, entrepriseId: number, o: OptionsFormulaires = {}): Promise<DonneesFormulaire | null> {
  const detail = await getMarcheById(marcheId, entrepriseId);
  const e = await getEntreprise(entrepriseId);
  if (!detail || !e) return null;
  const neant = (await db.select({ code: piecesDossier.code }).from(piecesDossier).where(and(eq(piecesDossier.marcheId, marcheId), eq(piecesDossier.statut, 'NEANT')))).map((x) => x.code);
  const m = detail.marche;
  // Profil du DAO du dossier : colonnes et modèles des formulaires
  const [pr] = await db.select({ p: marches.profilDao, s: marches.formulairesSaisies }).from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  let profil: { formulaires?: { valeur?: DonneesFormulaire['colonnesDao'] }; modeles?: Record<string, string> } | null = null;
  try { profil = JSON.parse(pr?.p ?? 'null'); } catch { profil = null; }
  return {
    entreprise: { ...e },
    marche: { numeroDao: m.numeroDao, objetMarche: m.objetMarche, autoriteContractante: m.autoriteContractante, lot: m.lot, nomPrm: m.nomPrm },
    lieu: o.lieu?.trim() || 'Ouagadougou',
    date: o.date && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : new Date().toISOString().slice(0, 10),
    // Lot 6 · Postes exigés par le DAO (avec l'expert affecté) ; sinon tous les experts de l'entreprise
    personnel: await (async () => {
      const postes = await listerPostes(marcheId, entrepriseId);
      return postes.length ? postes.map((x) => ({ poste: x.poste, nom: x.expertNom ?? 'Non pourvu' }))
        : (await listerExperts(entrepriseId)).map((x) => ({ poste: x.postePropose, nom: x.nomComplet }));
    })(),
    // Références du domaine du marché d'abord (groupe électrogène, solaire…), puis les autres
    similaires: trierPourMarche(await listerSimilaires(entrepriseId), m.objetMarche),
    neant,
    // Profil du DAO : colonnes des formulaires-tableaux du modèle du dossier
    colonnesDao: profil?.formulaires?.valeur ?? [],
    modelesDao: profil?.modeles ?? {},
    saisiesDao: (() => { try { return JSON.parse(pr?.s ?? '{}'); } catch { return {}; } })(),
    materiel: (await tableauMaterielMarche(marcheId, entrepriseId))?.lignes.map((l) => ({ description: l.description, quantite: l.quantite, ageEtat: l.ageEtat, appartenance: l.appartenance, exige: l.exige })) ?? [],
  };
}

/** Dessine un formulaire sur la page courante du document (en-tête et pied déjà gérés par l'appelant). */
function dessinerFormulaire(doc: PDFKit.PDFDocument, f: Formulaire, d: DonneesFormulaire) {
  const gauche = doc.page.margins.left;
  const largeur = doc.page.width - gauche - doc.page.margins.right;
  if (!f.sansEnTete) {
    doc.font('Helvetica').fontSize(10).text(lieuEtDate(d.lieu, d.date), gauche, doc.y, { width: largeur, align: 'right' });
    doc.moveDown(0.8).font('Helvetica-Bold').fontSize(10).text(referenceDossier(d.marche), gauche, doc.y, { width: largeur });
  }
  doc.moveDown(1).fontSize(12.5).text(f.titre, gauche, doc.y, { width: largeur, align: 'center', underline: true });
  doc.moveDown(0.8).font('Helvetica').fontSize(10);
  for (const p of f.paragraphes) {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 40) doc.addPage();
    // Titre de section (« 2. ORGANISATION DU CHANTIER », ou ligne « # … » des textes types) : gras ; « - » : puce en retrait
    const marque = p.startsWith('# ');
    const titre = marque || /^\d+\.\s+[A-ZÉÈÊÀÂÔÛÎÇ’' ,]+$/.test(p);
    const puce = /^[-–•➤✓]\s/.test(p);
    const texte = marque ? p.slice(2) : puce ? `•  ${p.replace(/^[-–•➤✓]\s+/, '')}` : p;
    doc.font(titre ? 'Helvetica-Bold' : 'Helvetica').text(texte, gauche + (puce ? 18 : 0), doc.y, { width: largeur - (puce ? 18 : 0), align: titre || puce ? 'left' : 'justify' }).moveDown(puce ? 0.25 : 0.5).font('Helvetica');
  }
  if (f.tableau) {
    const t = f.tableau;
    const xs = t.largeurs.reduce<number[]>((acc, w, i) => [...acc, acc[i] + w * largeur], [gauche]);
    const rangee = (cellules: string[], entete: boolean, fusion = false) => {
      const police = entete || fusion ? 'Helvetica-Bold' : 'Helvetica';
      const larg = (i: number) => (fusion ? largeur : t.largeurs[i] * largeur) - 8;
      const cell = fusion ? [cellules[0]] : cellules;
      const h = Math.max(...cell.map((c, i) => doc.font(police).fontSize(9).heightOfString(c || ' ', { width: larg(i) }))) + (fusion ? 18 : 8);
      if (doc.y + h > doc.page.height - doc.page.margins.bottom - 80) doc.addPage();
      const y = doc.y;
      if (entete) doc.rect(gauche, y, largeur, h).fill('#e5e7eb').fillColor('black');
      cell.forEach((c, i) => doc.font(police).fontSize(fusion ? 11 : 9).text(c, xs[i] + 4, y + (fusion ? 8 : 4), { width: larg(i), align: fusion || entete ? 'center' : 'left' }));
      doc.lineWidth(0.5).rect(gauche, y, largeur, h).stroke();
      if (!fusion) for (let i = 1; i < xs.length - 1; i++) doc.moveTo(xs[i], y).lineTo(xs[i], y + h).stroke();
      doc.x = gauche; doc.y = y + h;
    };
    rangee(t.entetes, true);
    // « NÉANT » (ou texte unique) : une seule cellule sur toute la largeur, comme les modèles papier
    if (t.neant && t.lignes.length === 1) rangee([t.lignes[0][0]], false, true);
    else for (const l of t.lignes) rangee(l, false);
  }
  // Titres de section après le tableau (« 2. MOYENS HUMAINS… ») en gras, comme avant le tableau
  for (const p of f.suite ?? []) {
    const titre = /^\d+\.\s+[A-ZÉÈÊÀÂÔÛÎÇ’' ,]+$/.test(p);
    doc.moveDown(0.5).font(titre ? 'Helvetica-Bold' : 'Helvetica').text(p, gauche, doc.y, { width: largeur }).font('Helvetica');
  }
  // Bloc de signature, à droite : qualité soulignée, place pour signature et cachet, nom
  if (f.signataire === false) return;
  if (doc.y > doc.page.height - doc.page.margins.bottom - 110) doc.addPage();
  const sig = f.signataire ?? { qualite: d.entreprise.qualiteSignataire?.trim() || 'Le Soumissionnaire', nom: d.entreprise.signataireNom?.trim() || '' };
  if (f.sansEnTete) doc.moveDown(1).font('Helvetica').fontSize(10).text(lieuEtDate(d.lieu, d.date), gauche + largeur / 2, doc.y, { width: largeur / 2, align: 'center' });
  doc.moveDown(2).font('Helvetica-Bold').fontSize(10).text(sig.qualite, gauche + largeur / 2, doc.y, { width: largeur / 2, align: 'center' });
  doc.moveDown(3.5).text(sig.nom, gauche + largeur / 2, doc.y, { width: largeur / 2, align: 'center', underline: true });
}

/** PDF d'un ou plusieurs formulaires (une page par formulaire, papier en-tête sur chaque page). */
export async function genererFormulairesPdf(marcheId: number, entrepriseId: number, codes: readonly CodeFormulaire[] = CODES_FORMULAIRES, o: OptionsFormulaires = {}): Promise<Buffer | null> {
  const d = await donneesFormulaires(marcheId, entrepriseId, o);
  if (!d) return null;
  return rendreFormulaires(entrepriseId, d, codes.map((c) => construireFormulaire(c, d)));
}

/** Documents générés · Rendu d'une liste de formulaires (une page chacun) sur papier en-tête. */
export async function rendreFormulaires(entrepriseId: number, d: DonneesFormulaire, liste: Formulaire[]): Promise<Buffer> {
  const e = d.entreprise;
  const entete = enteteEntreprise(entrepriseId, e.raisonSociale, (await getEntreprise(entrepriseId))?.enteteTexte);
  const pied = piedEntreprise({ ...e, comptesBancaires: (await getEntreprise(entrepriseId))?.comptesBancaires });
  const doc = new PDFDocument({ size: 'A4', margins: { top: 40, bottom: 70, left: 55, right: 55 }, info: { Title: `Formulaires ${d.marche.numeroDao}`, Author: e.raisonSociale } });
  const morceaux: Buffer[] = [];
  const fin = new Promise<Buffer>((ok, ko) => { doc.on('data', (c: Buffer) => morceaux.push(c)); doc.on('end', () => ok(Buffer.concat(morceaux))); doc.on('error', ko); });
  doc.on('pageAdded', () => { dessinerPied(doc, pied); dessinerEntete(doc, entete); });
  dessinerPied(doc, pied);
  dessinerEntete(doc, entete);
  liste.forEach((f, i) => {
    if (i > 0) doc.addPage();
    dessinerFormulaire(doc, f, d);
  });
  doc.end();
  return fin;
}
