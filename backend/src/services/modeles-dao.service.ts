// Conformité au DAO : lecture du DAO conservé (lettre, CV, ordre des pièces), CV de chaque expert au modèle du DAO,
// ordre des pièces de l'offre (détecté puis ajustable). Isolation : tout passe par (marcheId, entrepriseId).
import { and, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { marches } from '@backend/db/schema';
import { champsModele, champsManquants, exclusParDefaut, extraireModeleLettre, rendreLettreDao, type SaisieLettreDao } from '@domain/utils/lettre-modele-dao';
import { extraireModeleCv, extraireOrdreDao, proposerValeurCv, type OrdreDao } from '@domain/utils/modeles-dao';
import { definirModele, pdfModeleDao, texteDao } from '@backend/services/lettre-dao.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { getExpert } from '@backend/services/experts.service';

const json = <T>(t: string | null | undefined, defaut: T): T => { try { return t ? (JSON.parse(t) as T) : defaut; } catch { return defaut; } };

async function ligne(marcheId: number, entrepriseId: number) {
  const [m] = await db.select().from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  return m ?? null;
}

export interface EtatConformite { aUnDao: boolean; lettre: boolean; cv: boolean; ordre: OrdreDao }

export async function etatConformite(marcheId: number, entrepriseId: number): Promise<EtatConformite | null> {
  const m = await ligne(marcheId, entrepriseId);
  if (!m) return null;
  return { aUnDao: !!m.daoFichier, lettre: !!m.modeleLettre, cv: !!m.modeleCv, ordre: json<OrdreDao>(m.ordreDao, { technique: [], financiere: [] }) };
}

/** Lit le DAO conservé : modèle de lettre (s'il manque), modèle de CV, ordre des pièces. */
export async function lireDao(marcheId: number, entrepriseId: number): Promise<EtatConformite | 'SANS_DAO' | null> {
  const m = await ligne(marcheId, entrepriseId);
  if (!m) return null;
  const texte = await texteDao(marcheId, entrepriseId);
  if (texte === null) return 'SANS_DAO';
  if (!m.modeleLettre) { const l = extraireModeleLettre(texte); if (l) await definirModele(marcheId, entrepriseId, l); }
  const cv = extraireModeleCv(texte);
  const ordre = extraireOrdreDao(texte);
  await db.update(marches).set({ ...(cv ? { modeleCv: cv } : {}), ordreDao: JSON.stringify(ordre) }).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  return etatConformite(marcheId, entrepriseId);
}

const RUBRIQUE = /^[A-Z_]{2,30}$/;
export async function definirOrdre(marcheId: number, entrepriseId: number, o: OrdreDao): Promise<boolean> {
  const propre = (l: unknown) => (Array.isArray(l) ? [...new Set(l.filter((x): x is string => typeof x === 'string' && RUBRIQUE.test(x)))].slice(0, 40) : []);
  return (await db.update(marches).set({ ordreDao: JSON.stringify({ technique: propre(o?.technique), financiere: propre(o?.financiere) }) })
    .where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId))).returning({ id: marches.id })).length > 0;
}

export async function ordreDao(marcheId: number, entrepriseId: number): Promise<OrdreDao> {
  return (await etatConformite(marcheId, entrepriseId))?.ordre ?? { technique: [], financiere: [] };
}

/** Modèle de CV collé à la main (vide : retiré, retour au CV standard). */
export async function definirModeleCv(marcheId: number, entrepriseId: number, modele: string | null): Promise<boolean> {
  return (await db.update(marches).set({ modeleCv: modele?.trim() ? modele.trim().slice(0, 20000) : null })
    .where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId))).returning({ id: marches.id })).length > 0;
}

export interface CvDao {
  modele: string | null;
  champs: { champ: string; valeur: string }[];
  manquants: string[];
}

/** CV d'un expert au modèle du DAO : seuls les champs entre crochets, pré-remplis depuis la fiche de l'expert. */
export async function getCvDao(marcheId: number, entrepriseId: number, expertId: number, date = new Date().toISOString().slice(0, 10)): Promise<CvDao | null> {
  const m = await ligne(marcheId, entrepriseId);
  const x = await getExpert(expertId, entrepriseId);
  const e = await getEntreprise(entrepriseId);
  if (!m || !x || !e) return null;
  if (!m.modeleCv) return { modele: null, champs: [], manquants: [] };
  const saisies = json<Record<string, Record<string, string>>>(m.cvSaisies, {})[String(expertId)] ?? {};
  const d = { ...x, raisonSociale: e.raisonSociale, date, autorite: m.autoriteContractante, objet: m.objetMarche, references: x.referencesTexte };
  const champs = champsModele(m.modeleCv).map((champ) => ({ champ, valeur: saisies[champ] ?? proposerValeurCv(champ, d) }));
  const s: SaisieLettreDao = { valeurs: Object.fromEntries(champs.map((c) => [c.champ, c.valeur])), exclus: exclusParDefaut(m.modeleCv) };
  return { modele: m.modeleCv, champs, manquants: champsManquants(m.modeleCv, s) };
}

export async function enregistrerCvDao(marcheId: number, entrepriseId: number, expertId: number, valeurs: Record<string, string>): Promise<boolean> {
  const m = await ligne(marcheId, entrepriseId);
  if (!m || !(await getExpert(expertId, entrepriseId))) return false;
  const toutes = json<Record<string, Record<string, string>>>(m.cvSaisies, {});
  toutes[String(expertId)] = Object.fromEntries(Object.entries(valeurs ?? {}).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k.slice(0, 300), v.slice(0, 4000)]));
  await db.update(marches).set({ cvSaisies: JSON.stringify(toutes) }).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  return true;
}

/** PDF du CV au modèle du DAO (null sans modèle). */
export async function genererCvDaoPdf(marcheId: number, entrepriseId: number, expertId: number, date?: string): Promise<Buffer | null> {
  const cv = await getCvDao(marcheId, entrepriseId, expertId, date);
  if (!cv?.modele) return null;
  const s: SaisieLettreDao = { valeurs: Object.fromEntries(cv.champs.map((c) => [c.champ, c.valeur])), exclus: exclusParDefaut(cv.modele) };
  return pdfModeleDao(entrepriseId, 'Curriculum vitae', rendreLettreDao(cv.modele, s));
}

