// Partie 6 · Experts de l'entreprise (CV) : enregistrement, lecture, et PDF du CV au format « personnel clé »
import { and, asc, eq } from 'drizzle-orm';
import PDFDocument from 'pdfkit';
import type { DiplomeExpert, DonneesExpert, Expert, ExperienceExpert } from '@domain/entities';
import { db } from '@backend/db/index';
import { experts } from '@backend/db/schema';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';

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
    experiences: JSON.stringify(lignesPropres<ExperienceExpert>(d.experiences, ['periode', 'employeur', 'poste', 'missions'])),
    referencesTexte: (d.referencesTexte ?? '').trim(),
  };
}
function versExpert(l: typeof experts.$inferSelect): Expert {
  const json = <T>(t: string): T[] => { try { const v = JSON.parse(t); return Array.isArray(v) ? v : []; } catch { return []; } };
  return {
    id: l.id, entrepriseId: l.entrepriseId, nomComplet: l.nomComplet, postePropose: l.postePropose, dateNaissance: l.dateNaissance,
    nationalite: l.nationalite, telephone: l.telephone, email: l.email, anneesExperience: l.anneesExperience, langues: l.langues,
    diplomes: json<DiplomeExpert>(l.diplomes), experiences: json<ExperienceExpert>(l.experiences), referencesTexte: l.referencesTexte,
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
export async function supprimerExpert(id: number, entrepriseId: number): Promise<boolean> {
  return (await db.delete(experts).where(and(eq(experts.id, id), eq(experts.entrepriseId, entrepriseId))).returning({ id: experts.id })).length > 0;
}

/**
 * Partie 6 · CV au format usuel des DAO burkinabè (« Curriculum vitae du personnel clé proposé ») :
 * poste, identité, formation, langues, expérience, références, attestation et signature de l'expert.
 */
export function genererCvPdf(e: Expert, raisonSociale: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 50, bottom: 50, left: 55, right: 55 }, info: { Title: `CV ${e.nomComplet}`, Author: raisonSociale } });
    const morceaux: Buffer[] = [];
    doc.on('data', (c: Buffer) => morceaux.push(c));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
    doc.on('error', reject);
    const gauche = doc.page.margins.left;
    const largeur = doc.page.width - gauche - doc.page.margins.right;
    const VERT = '#0f766e';
    const rubrique = (n: number, titre: string) => {
      doc.moveDown(0.8).font('Helvetica-Bold').fontSize(10.5).fillColor(VERT).text(`${n}. ${titre.toUpperCase()}`, gauche, doc.y, { width: largeur });
      doc.moveTo(gauche, doc.y + 1).lineTo(gauche + largeur, doc.y + 1).lineWidth(0.5).strokeColor(VERT).stroke();
      doc.moveDown(0.4).fillColor('black').font('Helvetica').fontSize(10);
    };
    const champ = (libelle: string, valeur: string | null | undefined) =>
      doc.font('Helvetica-Bold').fontSize(10).text(`${libelle} : `, gauche, doc.y, { continued: true }).font('Helvetica').text(valeur?.trim() || '·');
    /** Tableau simple : en-têtes, puis une ligne par élément (largeurs en fractions). */
    const tableau = (entetes: string[], fractions: number[], lignes: string[][]) => {
      const xs = fractions.reduce<number[]>((acc, f, i) => [...acc, (acc[i] ?? gauche) + f * largeur], [gauche]);
      const rangee = (cellules: string[], gras: boolean) => {
        const hauteur = Math.max(...cellules.map((c, i) => doc.font(gras ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).heightOfString(c || '·', { width: fractions[i] * largeur - 8 }))) + 6;
        if (doc.y + hauteur > doc.page.height - doc.page.margins.bottom) doc.addPage();
        const y = doc.y;
        if (gras) doc.rect(gauche, y, largeur, hauteur).fill('#e2f2f0').fillColor('black');
        cellules.forEach((c, i) => doc.font(gras ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).text(c || '·', xs[i] + 4, y + 3, { width: fractions[i] * largeur - 8 }));
        doc.rect(gauche, y, largeur, hauteur).lineWidth(0.4).strokeColor('#94a3b8').stroke();
        doc.x = gauche; doc.y = y + hauteur;
      };
      rangee(entetes, true);
      if (!lignes.length) rangee(entetes.map(() => ''), false);
      lignes.forEach((l) => rangee(l, false));
    };

    doc.font('Helvetica-Bold').fontSize(15).fillColor(VERT).text('CURRICULUM VITAE', { align: 'center' });
    doc.font('Helvetica').fontSize(10).fillColor('#475569').text(`Personnel clé proposé par ${raisonSociale}`, { align: 'center' }).fillColor('black');

    rubrique(1, 'Poste proposé');
    doc.font('Helvetica-Bold').text(e.postePropose);
    rubrique(2, 'Identité');
    champ('Nom et prénoms', e.nomComplet);
    champ('Date de naissance', e.dateNaissance ? dateEnFrancais(e.dateNaissance) : null);
    champ('Nationalité', e.nationalite);
    champ('Téléphone', e.telephone);
    champ('Email', e.email);
    rubrique(3, 'Formation et diplômes');
    tableau(['Année', 'Diplôme', 'Établissement'], [0.15, 0.45, 0.4], e.diplomes.map((d) => [d.annee, d.diplome, d.etablissement]));
    rubrique(4, 'Langues');
    doc.text(e.langues?.trim() || '·');
    rubrique(5, 'Expérience professionnelle');
    champ("Nombre d'années d'expérience", `${e.anneesExperience} an${e.anneesExperience > 1 ? 's' : ''}`);
    doc.moveDown(0.3);
    tableau(['Période', 'Employeur', 'Poste occupé', 'Missions et réalisations'], [0.15, 0.22, 0.2, 0.43],
      e.experiences.map((x) => [x.periode, x.employeur, x.poste, x.missions]));
    rubrique(6, 'Références');
    doc.text(e.referencesTexte.trim() || '·', { width: largeur });
    rubrique(7, 'Attestation');
    doc.text("Je, soussigné(e), certifie en conscience que les renseignements ci-dessus décrivent fidèlement ma situation, mes qualifications et mon expérience. Je m'engage à être disponible pour la durée de la mission si l'offre est retenue.", { width: largeur, align: 'justify' });
    doc.moveDown(1.2).text('Fait à ......................................, le ......................................');
    doc.moveDown(1).font('Helvetica-Bold').text("Signature de l'expert :").font('Helvetica').text(e.nomComplet);
    doc.end();
  });
}
