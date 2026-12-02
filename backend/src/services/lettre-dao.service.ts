// Lettre de soumission conforme au DAO : modèle repris tel quel, champs entre crochets renseignés, PDF sur papier en-tête.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import { and, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { marches } from '@backend/db/schema';
import {
  champsManquants, champsModele, exclusParDefaut, extraireModeleLettre, paragraphesModele, proposerValeur, rendreLettreDao, type SaisieLettreDao,
} from '@domain/utils/lettre-modele-dao';
import { montantsLettre } from '@domain/utils/lettrePartie5';
import { lotCourt } from '@domain/utils/formulaires';
import { getMarcheById } from '@backend/services/marche.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { listerLignes } from '@backend/services/lignes.service';
import { cheminFichier } from '@backend/services/fichiers.service';
import { extraireDaoNatif } from '@backend/services/dao-import.service';
import { lireDocx } from '@backend/services/docx-reader';
import { dessinerEntete, dessinerPied, enteteEntreprise, piedEntreprise } from '@backend/services/entete.service';

export interface LettreDao {
  modele: string | null;
  /** Modèle du DAO type (le DAO du dossier n'a pas de modèle lisible) */
  modeleType?: boolean;
  paragraphes: { index: number; texte: string; consigne: boolean; optionnel: boolean; exclu: boolean }[];
  champs: { champ: string; valeur: string; propose: string }[];
  manquants: string[];
  montants: { totalHT: number; totalTTC: number };
}

const lireSaisie = (t: string | null): Partial<SaisieLettreDao> => { try { return t ? JSON.parse(t) : {}; } catch { return {}; } };

async function contexte(marcheId: number, entrepriseId: number) {
  const detail = await getMarcheById(marcheId, entrepriseId);
  const e = await getEntreprise(entrepriseId);
  if (!detail || !e) return null;
  const [brut] = await db.select({ modele: marches.modeleLettre, saisie: marches.lettreSaisie, dao: marches.daoFichier }).from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  const lignes = await listerLignes(marcheId);
  const montants = montantsLettre(lignes.map((l) => l.totalHT), e.regimeImposition, false);
  // Pas de modèle enregistré : celui du DAO du dossier (lu une fois) ; sinon aucune lettre (jamais une lettre libre ni un modèle d'un autre DAO)
  let modele = brut?.modele ?? null;
  const modeleType = false;
  // Une seule tentative de lecture du DAO (repérée dans la saisie) : le DAO n'est pas relu à chaque lettre
  if (!modele && brut?.dao && !brut.saisie) {
    try { if ((await extraireDepuisDao(marcheId, entrepriseId)) === 'OK') modele = (await db.select({ m: marches.modeleLettre }).from(marches).where(eq(marches.id, marcheId)))[0]?.m ?? null; } catch { /* DAO illisible */ }
    if (!modele) await db.update(marches).set({ lettreSaisie: JSON.stringify({ daoLu: true }) }).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  }
  return { m: detail.marche, e, modele, modeleType, saisie: lireSaisie(brut?.saisie ?? null), montants };
}

/** Modèle, champs (valeur saisie ou proposée), paragraphes retirés, champs encore vides. Null si le marché est inconnu. */
export async function getLettreDao(marcheId: number, entrepriseId: number, date = new Date().toISOString().slice(0, 10)): Promise<LettreDao | null> {
  const c = await contexte(marcheId, entrepriseId);
  if (!c) return null;
  const montants = { totalHT: c.montants.totalHT, totalTTC: c.montants.totalTTC };
  if (!c.modele) return { modele: null, paragraphes: [], champs: [], manquants: [], montants };
  const modeleType = c.modeleType;
  const d = { date, lieu: 'Ouagadougou', autorite: c.m.autoriteContractante.replace(/\s+/g, ' ').trim(), numeroDao: c.m.numeroDao.replace(/\s+/g, ' ').trim(),
    objet: c.m.objetMarche.replace(/\s+/g, ' ').trim(), lot: lotCourt(c.m.lot), totalHT: c.montants.totalHT, totalTTC: c.montants.totalTTC,
    raisonSociale: c.e.raisonSociale, signataire: c.e.mandataireNom?.trim() || c.e.signataireNom || null,
    qualite: c.e.mandataireNom?.trim() ? c.e.mandataireQualite ?? null : c.e.qualiteSignataire, delaiJours: c.m.delaiExecutionJours ?? null, adresse: c.e.adresse };
  const exclus = c.saisie.exclus ?? exclusParDefaut(c.modele);
  // Valeur saisie si elle existe, sinon proposée (le montant suit toujours le devis tant qu'il n'est pas saisi)
  const champs = champsModele(c.modele).map((champ) => { const propose = proposerValeur(champ, d); return { champ, propose, valeur: c.saisie.valeurs?.[champ] ?? propose }; });
  const saisie: SaisieLettreDao = { valeurs: Object.fromEntries(champs.map((x) => [x.champ, x.valeur])), exclus };
  return { modele: c.modele, modeleType, paragraphes: paragraphesModele(c.modele).map((p) => ({ ...p, exclu: exclus.includes(p.index) })), champs, manquants: champsManquants(c.modele, saisie), montants };
}

export async function enregistrerSaisieLettre(marcheId: number, entrepriseId: number, s: SaisieLettreDao): Promise<boolean> {
  const valeurs = Object.fromEntries(Object.entries(s.valeurs ?? {}).filter(([k, v]) => typeof k === 'string' && typeof v === 'string').map(([k, v]) => [k.slice(0, 300), v.slice(0, 1000)]));
  const exclus = Array.isArray(s.exclus) ? s.exclus.filter((x) => Number.isInteger(x)).slice(0, 200) : [];
  return (await db.update(marches).set({ lettreSaisie: JSON.stringify({ valeurs, exclus }) }).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId))).returning({ id: marches.id })).length > 0;
}

/** Modèle collé à la main (copie du DAO) ; vide : retire le modèle (retour à la lettre standard). */
export async function definirModele(marcheId: number, entrepriseId: number, modele: string | null): Promise<boolean> {
  return (await db.update(marches).set({ modeleLettre: modele?.trim() ? modele.trim().slice(0, 20000) : null, lettreSaisie: null })
    .where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId))).returning({ id: marches.id })).length > 0;
}

/** Texte du DAO conservé du marché (Word, ou PDF natif sans OCR) ; null sans DAO. */
export async function texteDao(marcheId: number, entrepriseId: number): Promise<string | null> {
  const [m] = await db.select({ f: marches.daoFichier }).from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  const chemin = cheminFichier(entrepriseId, m?.f);
  if (!chemin) return null;
  const tampon = fs.readFileSync(chemin);
  // Word : texte avec la numérotation automatique (« a) », « b) »…) pour reprendre les modèles exactement
  if (tampon.subarray(0, 2).toString() === 'PK') return (await lireDocx(tampon, true)).texte;
  const tmp = path.join(os.tmpdir(), `gmp-dao-${crypto.randomUUID()}.pdf`);
  fs.writeFileSync(tmp, tampon, { mode: 0o600 });
  try { return (await extraireDaoNatif(tmp, { ocr: false })).texteComplet; } finally { fs.rmSync(tmp, { force: true }); }
}

/** Ré-extraction du modèle depuis le DAO conservé du marché. */
export async function extraireDepuisDao(marcheId: number, entrepriseId: number): Promise<'OK' | 'SANS_DAO' | 'INTROUVABLE'> {
  const texte = await texteDao(marcheId, entrepriseId);
  if (texte === null) return 'SANS_DAO';
  const modele = extraireModeleLettre(texte);
  if (!modele) return 'INTROUVABLE';
  await definirModele(marcheId, entrepriseId, modele);
  return 'OK';
}

/** PDF d'un formulaire du DAO rendu (papier en-tête de l'entreprise) : titre centré, paragraphes, champs vides en orange. */
export async function pdfModeleDao(entrepriseId: number, titreDoc: string, paragraphes: { texte: string; titre: boolean; manquant: boolean }[]): Promise<Buffer | null> {
  const e = await getEntreprise(entrepriseId);
  if (!e) return null;
  const doc = new PDFDocument({ size: 'A4', margins: { top: 40, bottom: 70, left: 60, right: 60 }, info: { Title: titreDoc, Author: e.raisonSociale } });
  const morceaux: Buffer[] = [];
  const fin = new Promise<Buffer>((ok, ko) => { doc.on('data', (c: Buffer) => morceaux.push(c)); doc.on('end', () => ok(Buffer.concat(morceaux))); doc.on('error', ko); });
  const entete = enteteEntreprise(entrepriseId, e.raisonSociale, e.enteteTexte);
  const pied = piedEntreprise(e);
  doc.on('pageAdded', () => { dessinerPied(doc, pied); dessinerEntete(doc, entete); });
  dessinerPied(doc, pied);
  dessinerEntete(doc, entete);
  const gauche = doc.page.margins.left;
  const largeur = doc.page.width - gauche - doc.page.margins.right;
  for (const p of paragraphes) {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 40) doc.addPage();
    if (p.titre) { doc.moveDown(0.5).font('Helvetica-Bold').fontSize(13).text(p.texte.toUpperCase(), gauche, doc.y, { width: largeur, align: 'center' }).moveDown(0.8); continue; }
    // Champ encore vide : laissé entre crochets, en orange, pour qu'il saute aux yeux
    doc.font('Helvetica').fontSize(10.5).fillColor(p.manquant ? '#c2410c' : 'black');
    // Alinéas numérotés du modèle (« a) », « 1. », puces) : numéro en marge, texte en retrait, comme dans le DAO
    const alinea = p.texte.match(/^(\(?[a-z]{1,2}\)|\(?[ivx]{1,4}\)|\d{1,2}[.)]|-)\s+([\s\S]*)$/i);
    if (alinea) {
      const y = doc.y;
      doc.text(alinea[1] === '-' ? '•' : alinea[1], gauche + 8, y, { width: 22 });
      doc.text(alinea[2], gauche + 30, y, { width: largeur - 30, align: 'justify' });
    } else if (p.texte.startsWith('\u2003')) doc.text(p.texte.slice(1), gauche + 30, doc.y, { width: largeur - 30, align: 'justify' });
    else doc.text(p.texte, gauche, doc.y, { width: largeur, align: 'justify' });
    doc.fillColor('black').moveDown(0.45);
  }
  doc.end();
  return fin;
}

/** PDF de la lettre conforme au modèle du DAO (null si pas de modèle ou marché inconnu). */
export async function genererLettreDaoPdf(marcheId: number, entrepriseId: number, date?: string): Promise<Buffer | null> {
  const l = await getLettreDao(marcheId, entrepriseId, date);
  if (!l?.modele) return null;
  const s: SaisieLettreDao = { valeurs: Object.fromEntries(l.champs.map((c) => [c.champ, c.valeur])), exclus: l.paragraphes.filter((p) => p.exclu).map((p) => p.index) };
  return pdfModeleDao(entrepriseId, 'Lettre de soumission', rendreLettreDao(l.modele, s));
}
