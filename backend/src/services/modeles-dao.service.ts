// Conformité au DAO : lecture du DAO conservé (lettre, CV, ordre des pièces), CV de chaque expert au modèle du DAO,
// ordre des pièces de l'offre (détecté puis ajustable). Isolation : tout passe par (marcheId, entrepriseId).
import { and, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { marches, modelesDao } from '@backend/db/schema';
import { comparerSignatures, extraireProfilDao, type ChampProfil, type ProfilDao } from '@domain/utils/profil-dao';
import { ajouterPoste, listerPostes } from '@backend/services/controles-technique.service';
import { tableauMaterielMarche, enregistrerMaterielExige } from '@backend/services/references.service';
import { desc, ne } from 'drizzle-orm';
import { garantieDuLot as garantieDuLotMarche, nombreDans } from '@domain/utils/profil-dao';
import { champsModele, champsManquants, exclusParDefaut, extraireModeleLettre, rendreLettreDao, type SaisieLettreDao } from '@domain/utils/lettre-modele-dao';
import { extraireModeleCv, extraireOrdreDao, proposerValeurCv, type OrdreDao } from '@domain/utils/modeles-dao';
import { definirModele, pdfModeleDao, texteDao } from '@backend/services/lettre-dao.service';
import { getEntreprise } from '@backend/services/entreprise.service';
import { getExpert } from '@backend/services/experts.service';
import { donneesFormulaires } from '@backend/services/formulaires.service';
import { champsFormulaireDao, formulaireDepuisModele } from '@domain/utils/formulaires-dao';

const json = <T>(t: string | null | undefined, defaut: T): T => { try { return t ? (JSON.parse(t) as T) : defaut; } catch { return defaut; } };

async function ligne(marcheId: number, entrepriseId: number) {
  const [m] = await db.select().from(marches).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  return m ?? null;
}

export interface ComparaisonModele { reference: string; ajoutes: string[]; retires: string[] }
export interface EtatConformite { aUnDao: boolean; lettre: boolean; cv: boolean; ordre: OrdreDao; profil: ProfilDao | null; comparaison: ComparaisonModele | null }

/** Comparaison avec le dernier modèle de DAO connu de l'entreprise (même autorité de préférence). */
async function comparer(marcheId: number, entrepriseId: number, autorite: string, signature: string[]): Promise<ComparaisonModele | null> {
  const autres = await db.select().from(modelesDao).where(and(eq(modelesDao.entrepriseId, entrepriseId), ne(modelesDao.marcheId, marcheId))).orderBy(desc(modelesDao.creeLe)).limit(50);
  const ref = autres.find((x) => x.autorite === autorite) ?? autres[0];
  if (!ref) return null;
  return { reference: `${ref.numeroDao ?? 'DAO'} (${ref.autorite})`, ...comparerSignatures(signature, json<string[]>(ref.signature, [])) };
}

export async function etatConformite(marcheId: number, entrepriseId: number): Promise<EtatConformite | null> {
  const m = await ligne(marcheId, entrepriseId);
  if (!m) return null;
  const profil = json<ProfilDao | null>(m.profilDao, null);
  return { aUnDao: !!m.daoFichier, lettre: !!m.modeleLettre, cv: !!m.modeleCv, ordre: json<OrdreDao>(m.ordreDao, { technique: [], financiere: [] }), profil,
    comparaison: profil ? await comparer(marcheId, entrepriseId, m.autoriteContractante, profil.signature) : null };
}

/** Lit le DAO conservé : modèle de lettre (s'il manque), modèle de CV, ordre des pièces. */
export async function lireDao(marcheId: number, entrepriseId: number): Promise<EtatConformite | 'SANS_DAO' | null> {
  const m = await ligne(marcheId, entrepriseId);
  if (!m) return null;
  const texte = await texteDao(marcheId, entrepriseId);
  if (texte === null) return 'SANS_DAO';
  // Lettre : reprise si absente, ou si celle enregistrée a perdu la numérotation du DAO (« a) », « b) »…)
  const numerotee = (t: string) => /^\s*\(?[a-z]\)\s/m.test(t);
  const lettre = extraireModeleLettre(texte);
  if (lettre && (!m.modeleLettre || (!numerotee(m.modeleLettre) && numerotee(lettre)))) await definirModele(marcheId, entrepriseId, lettre);
  const cv = extraireModeleCv(texte);
  const ordre = extraireOrdreDao(texte);
  // Profil du DAO : relu (non validé) tant que l'utilisateur ne l'a pas validé
  const ancien = json<ProfilDao | null>(m.profilDao, null);
  // Profil validé : conservé, complété des modèles de formulaires s'il a été validé avant leur reprise
  const profil = ancien?.valide ? { ...ancien, modeles: ancien.modeles ?? extraireProfilDao(texte).modeles } : extraireProfilDao(texte);
  await db.update(marches).set({ ...(cv ? { modeleCv: cv } : {}), ordreDao: JSON.stringify(ordre), profilDao: JSON.stringify(profil) }).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  // Bibliothèque : une entrée par dossier
  const [deja] = await db.select({ id: modelesDao.id }).from(modelesDao).where(and(eq(modelesDao.entrepriseId, entrepriseId), eq(modelesDao.marcheId, marcheId)));
  if (!deja) await db.insert(modelesDao).values({ entrepriseId, marcheId, autorite: m.autoriteContractante.slice(0, 255), numeroDao: m.numeroDao.slice(0, 100), signature: JSON.stringify(profil.signature) });
  await appliquerProfil(marcheId, entrepriseId, profil);
  return etatConformite(marcheId, entrepriseId);
}

/**
 * Le profil alimente le dossier : postes exigés (personnel clé), matériel exigé, montant de la garantie du lot.
 * Rien n'est écrasé : seuls les éléments encore vides sont remplis.
 */
export async function appliquerProfil(marcheId: number, entrepriseId: number, p: ProfilDao): Promise<void> {
  const m = await ligne(marcheId, entrepriseId);
  if (!m) return;
  if (p.personnel.valeur.length && !(await listerPostes(marcheId, entrepriseId)).length) {
    for (const x of p.personnel.valeur) for (let i = 0; i < Math.max(1, Math.min(x.nombre, 10)); i++) {
      await ajouterPoste(marcheId, x.poste, [x.qualification, x.experienceAnnees ? `${x.experienceAnnees} ans d’expérience` : '', x.similaires ? `${x.similaires} travaux similaires` : ''].filter(Boolean).join(' · ') || null);
    }
  }
  if (p.materiel.valeur.length && !(await tableauMaterielMarche(marcheId, entrepriseId))?.exige.length) {
    await enregistrerMaterielExige(marcheId, entrepriseId, p.materiel.valeur.map((x) => ({ designation: x.designation, quantite: nombreDans(x.nombre) ?? 1 })));
  }
  const garantie = garantieDuLotMarche(p, m.lot);
  if (garantie && !(Number(m.montantCautionExige) > 0)) {
    await db.update(marches).set({ montantCautionExige: String(garantie) }).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  }
}

/** Profil corrigé ou validé par l'utilisateur (champs simples) ; la validation le fige pour ce dossier. */
export async function majProfil(marcheId: number, entrepriseId: number, d: Partial<{ copies: number | null; mentionEnveloppe: string | null; adresseDepot: string | null; agrement: string | null; validiteJours: number | null; garanties: { lot: string; montant: number }[]; valide: boolean }>): Promise<EtatConformite | null> {
  const m = await ligne(marcheId, entrepriseId);
  if (!m) return null;
  const p = json<ProfilDao | null>(m.profilDao, null);
  if (!p) return etatConformite(marcheId, entrepriseId);
  const corrige = <T>(c: ChampProfil<T>, v: T | undefined): ChampProfil<T> => (v === undefined ? c : { ...c, valeur: v, statut: 'TROUVE', source: c.source ?? 'Saisi' });
  const texte = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 600) || null : v === null ? null : undefined);
  const entier = (v: unknown) => (v === null ? null : Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1000 ? (v as number) : undefined);
  const nouveau: ProfilDao = {
    ...p,
    copies: corrige(p.copies, entier(d.copies)),
    mentionEnveloppe: corrige(p.mentionEnveloppe, texte(d.mentionEnveloppe) as string | null | undefined),
    adresseDepot: corrige(p.adresseDepot, texte(d.adresseDepot) as string | null | undefined),
    agrement: corrige(p.agrement, texte(d.agrement) as string | null | undefined),
    validiteJours: corrige(p.validiteJours, entier(d.validiteJours)),
    garanties: Array.isArray(d.garanties) ? corrige(p.garanties, d.garanties.filter((g) => g && typeof g.lot === 'string' && Number(g.montant) > 0).map((g) => ({ lot: g.lot.slice(0, 30), montant: Math.round(Number(g.montant)) })).slice(0, 20)) : p.garanties,
    valide: typeof d.valide === 'boolean' ? d.valide : p.valide,
  };
  await db.update(marches).set({ profilDao: JSON.stringify(nouveau) }).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  if (nouveau.valide) await appliquerProfil(marcheId, entrepriseId, nouveau);
  return etatConformite(marcheId, entrepriseId);
}

const RUBRIQUE = /^[A-Z_]{2,30}$/;
export async function definirOrdre(marcheId: number, entrepriseId: number, o: OrdreDao): Promise<boolean> {
  const propre = (l: unknown) => (Array.isArray(l) ? [...new Set(l.filter((x): x is string => typeof x === 'string' && RUBRIQUE.test(x)))].slice(0, 40) : []);
  // Les formulaires demandés par le DAO (mentions) sont conservés quand l'ordre est ajusté à la main
  const mentions = (await etatConformite(marcheId, entrepriseId))?.ordre.mentions;
  return (await db.update(marches).set({ ordreDao: JSON.stringify({ technique: propre(o?.technique), financiere: propre(o?.financiere), ...(mentions ? { mentions } : {}) }) })
    .where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId))).returning({ id: marches.id })).length > 0;
}

/** Ordre du DAO ; avec auto : le DAO conservé est lu une première fois s'il ne l'a jamais été. */
export async function ordreDao(marcheId: number, entrepriseId: number, auto = false): Promise<OrdreDao> {
  if (auto) {
    const m = await ligne(marcheId, entrepriseId);
    if (m && m.ordreDao === null && m.daoFichier) { try { await lireDao(marcheId, entrepriseId); } catch { /* DAO illisible : ordre par défaut */ } }
  }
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


/* --- Formulaires de la Section III au modèle du DAO : champs entre crochets à renseigner --- */

export interface FormulaireDaoEdition { code: string; titre: string; champs: { champ: string; valeur: string; propose: string }[]; apercu: string[]; vides: number }

/** Formulaires dont le DAO du dossier fournit le modèle, avec leurs champs entre crochets (saisis ou proposés) et l'aperçu. */
export async function formulairesDao(marcheId: number, entrepriseId: number): Promise<FormulaireDaoEdition[] | null> {
  const d = await donneesFormulaires(marcheId, entrepriseId);
  if (!d) return null;
  return Object.entries(d.modelesDao ?? {}).map(([code, modele]) => {
    const champs = champsFormulaireDao(modele, d, d.saisiesDao?.[code]);
    const f = formulaireDepuisModele(modele, d, d.saisiesDao?.[code]);
    return { code, titre: f.titre, champs, apercu: f.paragraphes, vides: champs.filter((c) => !c.valeur.trim() && !/^cocher|signature/i.test(c.champ)).length };
  });
}

export async function enregistrerFormulaireDao(marcheId: number, entrepriseId: number, code: string, valeurs: Record<string, string>): Promise<boolean> {
  const m = await ligne(marcheId, entrepriseId);
  if (!m || !/^[A-Z_]{2,40}$/.test(code)) return false;
  const toutes = json<Record<string, Record<string, string>>>(m.formulairesSaisies, {});
  toutes[code] = Object.fromEntries(Object.entries(valeurs ?? {}).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k.slice(0, 300), v.slice(0, 2000)]));
  await db.update(marches).set({ formulairesSaisies: JSON.stringify(toutes) }).where(and(eq(marches.id, marcheId), eq(marches.entrepriseId, entrepriseId)));
  return true;
}
