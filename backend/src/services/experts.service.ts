// Partie 6 · Experts de l'entreprise (CV) : enregistrement, lecture, et PDF du CV au format « personnel clé »
import { and, asc, eq } from 'drizzle-orm';
import PDFDocument from 'pdfkit';
import type { DiplomeExpert, DonneesExpert, Expert, ExperienceExpert } from '@domain/entities';
import { db } from '@backend/db/index';
import { experts } from '@backend/db/schema';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';
import { alertesDiplomes, decouperPeriode } from '@domain/rules/cv.rules';
import { cheminFichier, supprimerFichier } from '@backend/services/fichiers.service';
import { dessinerEntete, enteteEntreprise, type EnteteDocument } from '@backend/services/entete.service';

const texte = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const lignesPropres = <T extends object>(l: T[] | undefined, cles: (keyof T)[]): T[] =>
  (l ?? []).map((x) => Object.fromEntries(cles.map((k) => [k, String((x as Record<string, unknown>)[k as string] ?? '').trim().slice(0, 500)])) as T)
    .filter((x) => cles.some((k) => (x as Record<string, string>)[k as string]));

function versLigne(d: DonneesExpert) {
  return {
    nomComplet: d.nomComplet.trim(), postePropose: d.postePropose.trim(),
    dateNaissance: texte(d.dateNaissance), nationalite: texte(d.nationalite), telephone: texte(d.telephone), email: texte(d.email),
    anneesExperience: d.anneesExperience ?? 0, langues: texte(d.langues),
    diplomes: JSON.stringify(lignesPropres<DiplomeExpert>(d.diplomes, ['annee', 'diplome', 'etablissement'])),
    experiences: JSON.stringify(lignesPropres<ExperienceExpert>(d.experiences, ['periode', 'employeur', 'poste', 'missions', 'maitreOuvrage'])),
    referencesTexte: (d.referencesTexte ?? '').trim(),
    inclureDiplome: d.inclureDiplome === true,
    ignorerAlertes: d.ignorerAlertes === true,
  };
}
function versExpert(l: typeof experts.$inferSelect): Expert {
  const json = <T>(t: string): T[] => { try { const v = JSON.parse(t); return Array.isArray(v) ? v : []; } catch { return []; } };
  return {
    id: l.id, entrepriseId: l.entrepriseId, nomComplet: l.nomComplet, postePropose: l.postePropose, dateNaissance: l.dateNaissance,
    nationalite: l.nationalite, telephone: l.telephone, email: l.email, anneesExperience: l.anneesExperience, langues: l.langues,
    diplomes: json<DiplomeExpert>(l.diplomes), experiences: json<ExperienceExpert>(l.experiences), referencesTexte: l.referencesTexte,
    inclureDiplome: l.inclureDiplome, ignorerAlertes: l.ignorerAlertes,
    aUnCv: cheminFichier(l.entrepriseId, l.fichierCv) !== null, aUnDiplome: cheminFichier(l.entrepriseId, l.fichierDiplome) !== null,
    alertes: alertesDiplomes(l.dateNaissance, json<DiplomeExpert>(l.diplomes)),
  };
}

/** Experts de l'entreprise uniquement (isolation), par ordre alphabétique. */
export async function listerExperts(entrepriseId: number): Promise<Expert[]> {
  return (await db.select().from(experts).where(eq(experts.entrepriseId, entrepriseId)).orderBy(asc(experts.nomComplet))).map(versExpert);
}
export async function getExpert(id: number, entrepriseId: number): Promise<Expert | null> {
  const [l] = await db.select().from(experts).where(and(eq(experts.id, id), eq(experts.entrepriseId, entrepriseId)));
  return l ? versExpert(l) : null;
}
export async function creerExpert(entrepriseId: number, d: DonneesExpert): Promise<Expert> {
  const [l] = await db.insert(experts).values({ entrepriseId, ...versLigne(d) }).returning();
  return versExpert(l);
}
export async function majExpert(id: number, entrepriseId: number, d: DonneesExpert): Promise<Expert | null> {
  const [l] = await db.update(experts).set(versLigne(d)).where(and(eq(experts.id, id), eq(experts.entrepriseId, entrepriseId))).returning();
  return l ? versExpert(l) : null;
}
/** Partie 9 · Nom du fichier joint (CV ou diplôme) enregistré pour l'expert. */
export async function fichierExpert(id: number, entrepriseId: number, type: 'cv' | 'diplome'): Promise<string | null | undefined> {
  const [l] = await db.select({ cv: experts.fichierCv, diplome: experts.fichierDiplome }).from(experts).where(and(eq(experts.id, id), eq(experts.entrepriseId, entrepriseId)));
  return l ? l[type] : undefined;
}
export async function definirFichierExpert(id: number, entrepriseId: number, type: 'cv' | 'diplome', nom: string | null): Promise<Expert | null> {
  const ancien = await fichierExpert(id, entrepriseId, type);
  if (ancien === undefined) return null;
  if (ancien && ancien !== nom) supprimerFichier(entrepriseId, ancien);
  const [l] = await db.update(experts).set(type === 'cv' ? { fichierCv: nom } : { fichierDiplome: nom })
    .where(and(eq(experts.id, id), eq(experts.entrepriseId, entrepriseId))).returning();
  return l ? versExpert(l) : null;
}

export async function supprimerExpert(id: number, entrepriseId: number): Promise<boolean> {
  for (const t of ['cv', 'diplome'] as const) supprimerFichier(entrepriseId, await fichierExpert(id, entrepriseId, t));
  return (await db.delete(experts).where(and(eq(experts.id, id), eq(experts.entrepriseId, entrepriseId))).returning({ id: experts.id })).length > 0;
}

/** Partie 9 · Options du CV : en-tête de l'entreprise et image du diplôme (section finale). */
export interface OptionsCv { entete?: EnteteDocument; diplomeImage?: string | null; diplomePdfJoint?: boolean;
  /** DAO type PER-2 · coordonnées de l'employeur actuel (l'entreprise) */
  employeur?: { adresse?: string | null; telephone?: string | null; email?: string | null; contact?: string | null } }

/**
 * Partie 9 · CV au modèle du DAO (« Curriculum vitae du personnel clé proposé ») :
 * poste, renseignements personnels, formation (Diplôme · Année · Établissement), langues,
 * expérience (De · À · Société / Projet / Poste / Expérience), références, attestation, et diplôme en fin de CV si demandé.
 */
export function genererCvPdf(e: Expert, raisonSociale: string, o: OptionsCv = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 45, bottom: 50, left: 55, right: 55 }, info: { Title: `CV ${e.nomComplet}`, Author: raisonSociale } });
    const morceaux: Buffer[] = [];
    doc.on('data', (c: Buffer) => morceaux.push(c));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
    doc.on('error', reject);
    const gauche = doc.page.margins.left;
    const largeur = doc.page.width - gauche - doc.page.margins.right;
    const VERT = '#0f766e';
    const rubrique = (n: number, titre: string) => {
      if (doc.y > doc.page.height - 120) doc.addPage();
      doc.moveDown(0.8).font('Helvetica-Bold').fontSize(10.5).fillColor(VERT).text(`${n}. ${titre.toUpperCase()}`, gauche, doc.y, { width: largeur });
      doc.moveTo(gauche, doc.y + 1).lineTo(gauche + largeur, doc.y + 1).lineWidth(0.5).strokeColor(VERT).stroke();
      doc.moveDown(0.4).fillColor('black').font('Helvetica').fontSize(10);
    };
    /** Tableau simple : en-têtes, puis une ligne par élément (largeurs en fractions). */
    const tableau = (entetes: string[] | null, fractions: number[], lignes: string[][], premiereColonneGrasse = false) => {
      const xs = fractions.reduce<number[]>((acc, f, i) => [...acc, (acc[i] ?? gauche) + f * largeur], [gauche]);
      const rangee = (cellules: string[], gras: boolean) => {
        const police = (i: number) => (gras || (premiereColonneGrasse && i === 0) ? 'Helvetica-Bold' : 'Helvetica');
        const hauteur = Math.max(...cellules.map((c, i) => doc.font(police(i)).fontSize(9).heightOfString(c || '·', { width: fractions[i] * largeur - 8 }))) + 6;
        if (doc.y + hauteur > doc.page.height - doc.page.margins.bottom) doc.addPage();
        const y = doc.y;
        if (gras) doc.rect(gauche, y, largeur, hauteur).fill('#e2f2f0').fillColor('black');
        cellules.forEach((c, i) => doc.font(police(i)).fontSize(9).text(c || '·', xs[i] + 4, y + 3, { width: fractions[i] * largeur - 8 }));
        doc.rect(gauche, y, largeur, hauteur).lineWidth(0.4).strokeColor('#94a3b8').stroke();
        doc.x = gauche; doc.y = y + hauteur;
      };
      if (entetes) rangee(entetes, true);
      if (!lignes.length) rangee(fractions.map(() => ''), false);
      lignes.forEach((l) => rangee(l, false));
    };

    // Partie 4 · En-tête personnalisé de l'entreprise
    if (o.entete) dessinerEntete(doc, o.entete, VERT);
    // DAO type · Formulaire PER-2 « Modèle de Curriculum vitae du Personnel proposé » : rubriques et ordre du modèle
    doc.font('Helvetica-Bold').fontSize(13).fillColor(VERT).text('FORMULAIRE PER-2', gauche, doc.y, { width: largeur, align: 'center' });
    doc.fontSize(14).text('MODÈLE DE CURRICULUM VITAE DU PERSONNEL PROPOSÉ', { width: largeur, align: 'center' }).fillColor('black');
    doc.moveDown(0.6);
    tableau(null, [0.35, 0.65], [['Nom du Soumissionnaire', raisonSociale], ['Poste', e.postePropose]], true);
    rubrique(1, 'Renseignements personnels');
    tableau(null, [0.35, 0.65], [
      ['Nom', e.nomComplet],
      ['Date de naissance', e.dateNaissance ? dateEnFrancais(e.dateNaissance) : ''],
      ['Qualifications professionnelles', e.diplomes.map((d) => [d.diplome, d.annee, d.etablissement].filter((x) => x?.trim()).join(' · ')).join('\n')],
    ], true);
    rubrique(2, 'Employeur actuel');
    const emp = o.employeur ?? {};
    const chez = e.experiences.filter((x) => x.employeur && raisonSociale && x.employeur.toLowerCase().includes(raisonSociale.toLowerCase().replace(/\s+(sarl|sa|sas|suarl)$/i, '')));
    const entree = chez.map((x) => x.periode.match(/\b(19|20)\d{2}\b/)?.[0]).filter(Boolean).sort()[0];
    tableau(null, [0.35, 0.65], [
      ['Nom de l’employeur', raisonSociale],
      ['Adresse de l’employeur', emp.adresse ?? ''],
      ['Téléphone', emp.telephone ?? ''],
      ['Contact (responsable / chargé du personnel)', emp.contact ?? ''],
      ['Télécopie', ''],
      ['E-mail', emp.email ?? ''],
      ['Poste occupé', e.postePropose],
      ['Nombre d’années avec le présent employeur', entree ? `Depuis ${entree}` : ''],
    ], true);
    rubrique(3, 'Expérience professionnelle');
    doc.font('Helvetica-Oblique').fontSize(9).text('Expérience professionnelle en ordre chronologique inverse ; expérience technique et de gestionnaire pertinente pour le projet.', gauche, doc.y, { width: largeur }).font('Helvetica').fontSize(10).moveDown(0.3);
    tableau(['De', 'À', 'Société / Projet / Position / Expérience technique et de gestionnaire pertinente'], [0.12, 0.12, 0.76],
      e.experiences.map((x) => {
        const { de, a } = decouperPeriode(x.periode);
        return [de, a, [x.employeur, x.maitreOuvrage ? `Projet pour ${x.maitreOuvrage.trim()}` : '', x.poste, x.missions].map((t) => (t ?? '').trim()).filter(Boolean).join(' · ')];
      }));
    doc.moveDown(0.8).font('Helvetica-Oblique').fontSize(8.5).text('NB : CV actualisé et signé par le titulaire, accompagné des copies légalisées des diplômes requis ou attestations, et des copies des attestations/certificats de travail.', gauche, doc.y, { width: largeur });
    doc.moveDown(1.2).font('Helvetica').fontSize(10).text('Fait à ......................................, le ......................................', gauche, doc.y, { width: largeur });
    doc.moveDown(1).font('Helvetica-Bold').text('Signature du titulaire :').font('Helvetica').text(e.nomComplet);

    // Partie 9 · Section « Diplôme » en fin de CV (facultative) : image du diplôme, ou renvoi à la copie PDF jointe
    if (e.inclureDiplome) {
      doc.addPage();
      doc.font('Helvetica-Bold').fontSize(13).fillColor(VERT).text('DIPLÔME', gauche, doc.y, { width: largeur, align: 'center' }).fillColor('black');
      const principal = e.diplomes[0];
      if (principal) doc.moveDown(0.5).font('Helvetica').fontSize(10).text(`${principal.diplome} · ${principal.annee} · ${principal.etablissement}`, { width: largeur, align: 'center' });
      doc.moveDown(1);
      let place = false;
      if (o.diplomeImage) {
        try { doc.image(o.diplomeImage, gauche, doc.y, { fit: [largeur, doc.page.height - doc.y - 70], align: 'center' }); place = true; } catch { place = false; }
      }
      if (!place) doc.font('Helvetica-Oblique').fontSize(10).text(o.diplomePdfJoint ? 'Copie du diplôme jointe en fichier séparé (PDF).' : 'Copie du diplôme à joindre.', { width: largeur, align: 'center' });
    }
    doc.end();
  });
}

/** Partie 9 · Options du CV : en-tête (logo + texte) de l'entreprise et diplôme joint (image intégrée, PDF signalé). */
export async function optionsCvExpert(e: Expert, entreprise: { raisonSociale: string; enteteTexte?: string | null; adresse?: string | null; telephone?: string | null; email?: string | null; signataireNom?: string | null; qualiteSignataire?: string | null }): Promise<OptionsCv> {
  const diplome = cheminFichier(e.entrepriseId, await fichierExpert(e.id, e.entrepriseId, 'diplome'));
  return {
    entete: enteteEntreprise(e.entrepriseId, entreprise.raisonSociale, entreprise.enteteTexte),
    diplomeImage: diplome && /\.(png|jpg)$/i.test(diplome) ? diplome : null,
    diplomePdfJoint: !!diplome && /\.pdf$/i.test(diplome),
    employeur: { adresse: entreprise.adresse, telephone: entreprise.telephone, email: entreprise.email,
      contact: [entreprise.signataireNom, entreprise.qualiteSignataire].filter((x) => x?.trim()).join(', ') || null },
  };
}
