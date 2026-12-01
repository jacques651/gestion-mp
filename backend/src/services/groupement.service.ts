// Partie 8 — Groupement d'entreprises : création, consolidation des capacités, accord PDF
import PDFDocument from 'pdfkit';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { entreprises, groupementMembres, groupements, marches } from '@backend/db/schema';
import type { GroupementVue, MembreGroupementVue, NouveauGroupementData } from '@domain/entities';
import { consoliderCapacites as consolider, validerGroupement, type CapacitesConsolidees, type TypeGroupement } from '@domain/rules/groupement.rules';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';
import { MANUEL_8_2 } from '@domain/utils/textesManuel';

export class ErreurGroupement extends Error {
  constructor(message: string, public statusCode: 400 | 404 | 409) { super(message); }
}

/** Marché appartenant à l'entreprise de l'utilisateur (isolation des données). */
async function marcheDe(marcheId: number, entrepriseId: number) {
  const [m] = await db.select().from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  return m ?? null;
}

/**
 * Entreprise membre retrouvée par IFU, ou créée comme « partenaire » (fiche sans compte utilisateur).
 * Seuls l'identifiant et la raison sociale sont utilisés : aucune autre donnée d'une autre entreprise n'est exposée.
 */
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// PGlite n'a qu'une connexion : dans une transaction, toutes les requêtes passent par « tx » (sinon blocage)
async function entreprisePourIfu(tx: Transaction, ifu: string, raisonSociale: string): Promise<number> {
  const propre = ifu.trim().toUpperCase();
  const [e] = await tx.select({ id: entreprises.id }).from(entreprises).where(eq(entreprises.ifu, propre));
  if (e) return e.id;
  const [cree] = await tx.insert(entreprises).values({ raisonSociale: raisonSociale.trim(), ifu: propre }).returning({ id: entreprises.id });
  return cree.id;
}

/** Partie 8.1 — Création du groupement et de ses membres ; le mandataire est l'entreprise de l'utilisateur. */
export async function creerGroupement(marcheId: number, mandataireId: number, type: TypeGroupement, membres: NouveauGroupementData['membres']): Promise<GroupementVue> {
  const marche = await marcheDe(marcheId, mandataireId);
  if (!marche) throw new ErreurGroupement('Marché introuvable.', 404);
  const [mandataire] = await db.select().from(entreprises).where(eq(entreprises.id, mandataireId));
  // Inscription simplifiée : l'IFU du mandataire doit être saisi avant de constituer un groupement
  if (!mandataire.ifu) throw new ErreurGroupement('Renseignez d’abord l’IFU de votre entreprise dans « Fiche de l’entreprise ».', 400);
  const erreurs = validerGroupement(type, membres, mandataire.ifu);
  if (erreurs.length) throw new ErreurGroupement(`Groupement invalide : ${erreurs.join(', ')}.`, 400);
  const [existant] = await db.select({ id: groupements.id }).from(groupements).where(eq(groupements.marcheId, marcheId));
  if (existant) throw new ErreurGroupement('Un groupement existe déjà pour ce marché. Supprimez-le pour le recréer.', 409);

  const id = await db.transaction(async (tx) => {
    const [g] = await tx.insert(groupements).values({ marcheId, mandataireId, type }).returning({ id: groupements.id });
    for (const m of membres) {
      const entrepriseId = m.ifu.trim().toUpperCase() === mandataire.ifu ? mandataireId : await entreprisePourIfu(tx, m.ifu, m.raisonSociale);
      await tx.insert(groupementMembres).values({
        groupementId: g.id, entrepriseId, partTravaux: String(m.partTravaux),
        chiffreAffairesMoyen: String(m.chiffreAffairesMoyen ?? 0), materielCles: Math.round(m.materielCles ?? 0),
        experiencesSimilaires: Math.round(m.experiencesSimilaires ?? 0),
      });
    }
    return g.id;
  });
  return (await getGroupement(id))!;
}

export async function getGroupement(groupementId: number): Promise<GroupementVue | null> {
  const [g] = await db.select().from(groupements).where(eq(groupements.id, groupementId));
  if (!g) return null;
  const lignes = await db.select({
    entrepriseId: groupementMembres.entrepriseId, ifu: entreprises.ifu, raisonSociale: entreprises.raisonSociale,
    partTravaux: groupementMembres.partTravaux, chiffreAffairesMoyen: groupementMembres.chiffreAffairesMoyen,
    materielCles: groupementMembres.materielCles, experiencesSimilaires: groupementMembres.experiencesSimilaires,
  }).from(groupementMembres).innerJoin(entreprises, eq(groupementMembres.entrepriseId, entreprises.id))
    .where(eq(groupementMembres.groupementId, g.id)).orderBy(asc(groupementMembres.id));
  const membres: MembreGroupementVue[] = lignes.map((l) => ({
    ...l, ifu: l.ifu ?? '', partTravaux: Number(l.partTravaux), chiffreAffairesMoyen: Number(l.chiffreAffairesMoyen), estMandataire: l.entrepriseId === g.mandataireId,
  }));
  return { id: g.id, marcheId: g.marcheId, type: g.type as TypeGroupement, mandataireId: g.mandataireId, membres, capacites: consolider(membres), creeLe: g.createdAt!.toISOString() };
}

/** Groupement d'un marché de l'entreprise (null si aucun). */
export async function getGroupementDuMarche(marcheId: number, entrepriseId: number): Promise<GroupementVue | null> {
  if (!(await marcheDe(marcheId, entrepriseId))) throw new ErreurGroupement('Marché introuvable.', 404);
  const [g] = await db.select({ id: groupements.id }).from(groupements).where(eq(groupements.marcheId, marcheId));
  return g ? getGroupement(g.id) : null;
}

/** Groupement accessible seulement à l'entreprise propriétaire du marché. */
export async function getGroupementAutorise(groupementId: number, entrepriseId: number): Promise<GroupementVue | null> {
  const g = await getGroupement(groupementId);
  if (!g || !(await marcheDe(g.marcheId, entrepriseId))) return null;
  return g;
}

export async function supprimerGroupement(marcheId: number, entrepriseId: number): Promise<boolean> {
  if (!(await marcheDe(marcheId, entrepriseId))) return false;
  const r = await db.delete(groupements).where(eq(groupements.marcheId, marcheId)).returning({ id: groupements.id });
  return r.length > 0;
}

/** Partie 8.3 — Capacités consolidées (somme des capacités déclarées par les membres). */
export async function consoliderCapacites(groupementId: number): Promise<CapacitesConsolidees | null> {
  return (await getGroupement(groupementId))?.capacites ?? null;
}

// ---------------------------------------------------------------------------------------------
// Partie 8.2 du manuel — Accord de groupement (PDF)
// ---------------------------------------------------------------------------------------------

const ou = (v: string | null | undefined) => (v && v.trim() ? v.trim() : '·');

/** Partie 8.2 du manuel — Contenu de l'accord (fonction pure, testable). */
export interface TexteAccord {
  titre: string;
  preambule: { titre: string; texte: string }[]; // les 3 règles d'or, mot pour mot
  objet: string;
  membres: { raisonSociale: string; ifu: string; partTravaux: number; estMandataire: boolean }[];
  articles: { titre: string; texte: string }[];
  signatures: string[];
}

export function texteAccord(g: GroupementVue, m: { numeroDao: string; objetMarche: string; autoriteContractante: string }): TexteAccord {
  const mandataire = g.membres.find((x) => x.estMandataire)!;
  const solidaire = g.type === 'SOLIDAIRE';
  const articles: TexteAccord['articles'] = [
    {
      titre: 'Article 1 · Désignation du Mandataire unique',
      texte: `Les membres désignent ${mandataire.raisonSociale} (IFU ${mandataire.ifu}) comme Mandataire unique du groupement. Le Mandataire unique est habilité à signer l'offre et à engager le groupement auprès de ${ou(m.autoriteContractante)}.`,
    },
    solidaire
      ? {
        titre: 'Article 2 · Engagement solidaire',
        texte: "Les membres s'engagent conjointement et solidairement envers l'autorité contractante pour l'exécution de la totalité du marché. Chaque membre répond de l'exécution de l'ensemble des prestations, quelle que soit la part de travaux qui lui est attribuée dans le tableau ci-dessus.",
      }
      : {
        titre: 'Article 2 · Engagement conjoint',
        texte: "Chaque membre s'engage pour l'exécution de la part de travaux qui lui est attribuée dans le tableau ci-dessus. Le Mandataire unique est solidaire de chacun des membres pour leurs obligations envers l'autorité contractante, dans les conditions prévues par le dossier d'appel d'offres.",
      },
    {
      titre: 'Article 3 · Cumul des capacités',
      texte: `Conformément à la règle du cumul, les capacités des membres sont additionnées : chiffre d'affaires moyen cumulé de ${formaterMontant(g.capacites.chiffreAffairesMoyen)} F CFA, ${g.capacites.experiencesSimilaires} expériences similaires, ${g.capacites.materielCles} équipements clés.`,
    },
    {
      titre: 'Article 4 · Pièces administratives',
      texte: "Chaque membre s'engage à fournir ses propres pièces administratives à jour (ASF, CNSS, ANPE, RCCM), valables à la date limite de dépôt des offres. Les membres reconnaissent que l'absence d'une pièce pour un seul membre entraîne le rejet de tout le groupement.",
    },
    {
      titre: 'Article 5 · Durée',
      texte: "Le présent accord prend effet à sa signature par tous les membres. Il prend fin à l'expiration des obligations du marché s'il est attribué au groupement, ou à la notification du rejet de l'offre.",
    },
  ];
  return {
    titre: "ACCORD DE GROUPEMENT D'ENTREPRISES",
    preambule: [MANUEL_8_2.accord, MANUEL_8_2.cumul, MANUEL_8_2.pieces].map((r) => ({ titre: r.titre, texte: r.texte })),
    objet: `Les entreprises soussignées constituent un groupement ${solidaire ? 'solidaire' : 'conjoint'} en vue de soumissionner et, en cas d'attribution, d'exécuter le marché relatif à ${ou(m.objetMarche)} (Appel d'Offres ${ou(m.numeroDao)}), lancé par ${ou(m.autoriteContractante)}.`,
    membres: g.membres.map((x) => ({ raisonSociale: x.raisonSociale, ifu: x.ifu, partTravaux: x.partTravaux, estMandataire: x.estMandataire })),
    articles,
    signatures: g.membres.map((x) => `${x.raisonSociale}${x.estMandataire ? ' (Mandataire unique)' : ''} · IFU ${x.ifu}`),
  };
}

// Partie 8.2 du manuel — Mise en page de l'accord (A4, Helvetica)
export async function genererAccordGroupement(groupementId: number, entrepriseId: number): Promise<{ pdf: Buffer; nomFichier: string } | null> {
  const g = await getGroupementAutorise(groupementId, entrepriseId);
  if (!g) return null;
  const [m] = await db.select().from(marches).where(eq(marches.id, g.marcheId));
  const t = texteAccord(g, m);

  const pdf = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 50, bottom: 45, left: 60, right: 60 }, info: { Title: t.titre, Author: 'GESTION_MP' } });
    const morceaux: Buffer[] = [];
    doc.on('data', (c: Buffer) => morceaux.push(c));
    doc.on('end', () => resolve(Buffer.concat(morceaux)));
    doc.on('error', reject);
    const gauche = doc.page.margins.left;
    const largeur = doc.page.width - gauche - doc.page.margins.right;
    const sautSiBesoin = (h: number) => { if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage(); };

    // Titre
    doc.font('Helvetica-Bold').fontSize(15).text(t.titre, { align: 'center' });
    doc.moveDown(0.25).font('Helvetica').fontSize(10).fillColor('#475569')
      .text(`Groupement ${g.type === 'SOLIDAIRE' ? 'solidaire' : 'conjoint'} · Marché ${m.numeroDao} · ${m.autoriteContractante}`, { align: 'center' }).fillColor('black');
    doc.moveDown(1);

    // Préambule : les 3 règles d'or de la Partie 8.2, citées mot pour mot dans un encadré
    const yCadre = doc.y;
    doc.font('Helvetica-Bold').fontSize(10.5).text('Préambule · Règles applicables au groupement (Partie 8.2 du manuel)', gauche + 10, yCadre + 8, { width: largeur - 20 });
    doc.moveDown(0.4);
    for (const r of t.preambule) {
      doc.font('Helvetica-Bold').fontSize(9.5).text(`${r.titre} : `, gauche + 10, doc.y, { width: largeur - 20, continued: true })
        .font('Helvetica-Oblique').text(`« ${r.texte} »`, { align: 'justify' });
      doc.moveDown(0.35);
    }
    const hCadre = doc.y - yCadre + 4;
    doc.rect(gauche, yCadre, largeur, hCadre).lineWidth(0.8).strokeColor('#0f766e').stroke().strokeColor('black');
    doc.x = gauche;
    doc.y = yCadre + hCadre + 12;

    // Objet
    doc.font('Helvetica').fontSize(10.5).text(t.objet, gauche, doc.y, { width: largeur, align: 'justify' });
    doc.moveDown(0.8);

    // Tableau des membres
    const colonnes = [{ titre: 'Membre', l: largeur * 0.5 }, { titre: 'IFU', l: largeur * 0.25 }, { titre: 'Part de travaux', l: largeur * 0.25 }];
    const ligneTableau = (valeurs: string[], gras: boolean) => {
      sautSiBesoin(22);
      const y = doc.y;
      let x = gauche;
      doc.font(gras ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
      valeurs.forEach((v, i) => { doc.text(v, x + 5, y + 5, { width: colonnes[i].l - 10, lineBreak: false, ellipsis: true }); x += colonnes[i].l; });
      doc.rect(gauche, y, largeur, 20).lineWidth(0.5).stroke();
      doc.x = gauche;
      doc.y = y + 20;
    };
    ligneTableau(colonnes.map((c) => c.titre), true);
    for (const x of t.membres) ligneTableau([`${x.raisonSociale}${x.estMandataire ? ' (Mandataire)' : ''}`, x.ifu, `${formaterMontant(x.partTravaux)} %`], false);
    ligneTableau(['Total', '', `${formaterMontant(t.membres.reduce((s, x) => s + x.partTravaux, 0))} %`], true);
    doc.moveDown(0.8);

    // Articles
    for (const a of t.articles) {
      sautSiBesoin(50);
      doc.font('Helvetica-Bold').fontSize(10.5).text(a.titre, gauche, doc.y, { width: largeur });
      doc.font('Helvetica').text(a.texte, { width: largeur, align: 'justify' });
      doc.moveDown(0.55);
    }

    // Signatures de tous les membres
    sautSiBesoin(40 + t.signatures.length * 45);
    doc.moveDown(0.3).text(`Fait à Ouagadougou, le ${dateEnFrancais(new Date().toISOString().slice(0, 10))}, en ${g.membres.length + 1} exemplaires originaux.`);
    doc.moveDown(0.8).font('Helvetica-Bold').text('Signatures de tous les membres (nom, qualité, signature et cachet)');
    doc.moveDown(0.5).font('Helvetica').fontSize(10);
    for (const sgn of t.signatures) { doc.text(sgn); doc.moveDown(2); }
    doc.end();
  });
  const propre = m.numeroDao.normalize('NFD').replace(/[̀-ͯ°]/g, '').replace(/[^A-Za-z0-9-]+/g, '_').replace(/^_+|_+$/g, '');
  return { pdf, nomFichier: `accord-groupement-${propre || g.id}.pdf` };
}
