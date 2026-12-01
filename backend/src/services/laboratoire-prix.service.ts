// Lot 7 · Laboratoire de prix : taux par catégorie (entreprise) et calcul du prix de chaque ligne du devis.
// Le prix final (retenu ou calculé) est reporté dans la ligne : il alimente le BPU, le devis et la lettre.
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@backend/db/index';
import { lignesOffreFinanciere, prixLignes, tauxCategories } from '@backend/db/schema';
import { CHAMPS_TAUX, TAUX_DEFAUT, calculerPrixLigne, categorieProposee, type CalculPrix, type EntreePrix, type TauxCategorie } from '@domain/rules/laboratoire-prix.rules';
import { modifierLigne } from '@backend/services/lignes.service';

/** Taux de l'entreprise : catégories pré-remplies, remplacées ou complétées par ses propres réglages. */
export async function listerTaux(entrepriseId: number): Promise<TauxCategorie[]> {
  const propres = await db.select().from(tauxCategories).where(eq(tauxCategories.entrepriseId, entrepriseId)).orderBy(asc(tauxCategories.id));
  const lus = propres.map((t) => {
    let v: Record<string, number> = {};
    try { v = JSON.parse(t.taux); } catch { /* taux illisibles : zéros */ }
    return { code: t.code, libelle: t.libelle, ...Object.fromEntries(CHAMPS_TAUX.map((k) => [k, Number(v[k]) || 0])) } as TauxCategorie;
  });
  return [...TAUX_DEFAUT.filter((d) => !lus.some((x) => x.code === d.code)), ...lus]
    .sort((a, b) => (TAUX_DEFAUT.findIndex((d) => d.code === a.code) + 1 || 999) - (TAUX_DEFAUT.findIndex((d) => d.code === b.code) + 1 || 999));
}

export async function enregistrerTaux(entrepriseId: number, t: TauxCategorie): Promise<TauxCategorie[]> {
  const taux = JSON.stringify(Object.fromEntries(CHAMPS_TAUX.map((k) => [k, t[k]])));
  await db.insert(tauxCategories).values({ entrepriseId, code: t.code, libelle: t.libelle.trim(), taux })
    .onConflictDoUpdate({ target: [tauxCategories.entrepriseId, tauxCategories.code], set: { libelle: t.libelle.trim(), taux } });
  return listerTaux(entrepriseId);
}

export interface LigneLaboratoire {
  ligneId: number; numItem: string; designation: string; unite: string | null; quantite: number; prixActuel: number;
  /** Saisie enregistrée (null : ligne pas encore étudiée ; catégorie proposée d'après la désignation) */
  entree: EntreePrix | null; categorieProposee: string; calcul: CalculPrix | null;
}

export async function laboratoire(marcheId: number, entrepriseId: number): Promise<{ taux: TauxCategorie[]; lignes: LigneLaboratoire[] }> {
  const taux = await listerTaux(entrepriseId);
  const lignes = await db.select().from(lignesOffreFinanciere).where(eq(lignesOffreFinanciere.marcheId, marcheId)).orderBy(asc(lignesOffreFinanciere.id));
  const saisies = new Map((await db.select().from(prixLignes).where(eq(prixLignes.marcheId, marcheId))).map((p) => [p.ligneId, p]));
  return { taux, lignes: lignes.map((l) => {
    const p = saisies.get(l.id);
    const entree: EntreePrix | null = p ? { categorie: p.categorie, prixAchat: Number(p.prixAchat), autresFrais: Number(p.autresFrais), margePct: Number(p.margePct), prixRetenu: p.prixRetenu === null ? null : Number(p.prixRetenu) } : null;
    const t = entree ? taux.find((x) => x.code === entree.categorie) ?? taux[0] : null;
    return { ligneId: l.id, numItem: l.numItem, designation: l.designationDao, unite: l.uniteDao, quantite: Number(l.quantite), prixActuel: Number(l.prixUnitaireProposeHt),
      entree, categorieProposee: categorieProposee(l.designationDao), calcul: entree && t ? calculerPrixLigne(entree, t) : null };
  }) };
}

/** Enregistre la saisie d'une ligne et reporte le prix final dans le devis. Null si la ligne n'est pas dans ce marché. */
export async function enregistrerPrix(marcheId: number, entrepriseId: number, ligneId: number, e: EntreePrix, utiliserMercuriale: boolean): Promise<LigneLaboratoire | null> {
  const [l] = await db.select({ id: lignesOffreFinanciere.id }).from(lignesOffreFinanciere).where(and(eq(lignesOffreFinanciere.id, ligneId), eq(lignesOffreFinanciere.marcheId, marcheId)));
  if (!l) return null;
  const valeurs = { categorie: e.categorie, prixAchat: String(e.prixAchat), autresFrais: String(e.autresFrais), margePct: String(e.margePct), prixRetenu: e.prixRetenu === null ? null : String(e.prixRetenu) };
  await db.insert(prixLignes).values({ ligneId, marcheId, ...valeurs }).onConflictDoUpdate({ target: prixLignes.ligneId, set: valeurs });
  const taux = await listerTaux(entrepriseId);
  const calcul = calculerPrixLigne(e, taux.find((x) => x.code === e.categorie) ?? taux[0]);
  // Report automatique dans le devis (contrôle mercuriale recalculé si le marché l'utilise)
  if (calcul.prixFinal > 0) await modifierLigne(marcheId, ligneId, { prixUnitaireHT: calcul.prixFinal }, utiliserMercuriale);
  return (await laboratoire(marcheId, entrepriseId)).lignes.find((x) => x.ligneId === ligneId) ?? null;
}
