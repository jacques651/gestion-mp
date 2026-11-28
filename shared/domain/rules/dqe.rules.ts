// Étape 2 · Offre financière au format des dossiers réels : DQE par chapitres avec sous-totaux, BPU en lettres
import { nombreEnLettres } from '@domain/utils/nombreEnLettres';

export interface LigneDqe { numItem: string; designation: string; unite: string | null; quantite: number; prixUnitaireHT: number; totalHT: number; chapitre?: string | null; sousChapitre?: string | null }

export interface SousChapitreDqe { titre: string | null; lignes: LigneDqe[]; sousTotal: number }
export interface ChapitreDqe { titre: string | null; sousChapitres: SousChapitreDqe[]; sousTotal: number }
export interface DqeStructure { chapitres: ChapitreDqe[]; totalHT: number }

const arrondi = (x: number) => Math.round(x);

/**
 * Regroupe les lignes par chapitre puis sous-chapitre, dans l'ordre du DQE (un chapitre peut revenir plus loin :
 * il est alors repris à sa première position). Lignes sans chapitre : groupe sans titre, sans sous-total affiché.
 */
export function structurerDqe(lignes: LigneDqe[]): DqeStructure {
  const chapitres: ChapitreDqe[] = [];
  for (const l of lignes) {
    const tc = l.chapitre?.trim() || null;
    let ch = chapitres.find((c) => c.titre === tc);
    if (!ch) { ch = { titre: tc, sousChapitres: [], sousTotal: 0 }; chapitres.push(ch); }
    const ts = l.sousChapitre?.trim() || null;
    let sc = ch.sousChapitres.find((s) => s.titre === ts);
    if (!sc) { sc = { titre: ts, lignes: [], sousTotal: 0 }; ch.sousChapitres.push(sc); }
    sc.lignes.push(l);
    sc.sousTotal = arrondi(sc.sousTotal + l.totalHT);
    ch.sousTotal = arrondi(ch.sousTotal + l.totalHT);
  }
  return { chapitres, totalHT: arrondi(chapitres.reduce((s, c) => s + c.sousTotal, 0)) };
}

/** Numéro du chapitre pour le libellé du sous-total : « I-TERRASSEMENT… » → « I », « 0 · Travaux… » → « 0 ». */
export function numeroChapitre(titre: string): string {
  return titre.match(/^\s*([IVXLC]+|\d+(?:\.\d+)?)\b/)?.[1] ?? titre;
}

/** Prix unitaire en lettres pour le BPU (minuscules, comme les modèles : « deux mille cinq cents »). */
export function prixUnitaireEnLettres(prix: number): string {
  return nombreEnLettres(Math.round(prix)).toLowerCase();
}

/** « Arrêté le présent devis à la somme de : Cinquante six millions … (56 829 296) FRANCS CFA TTC. » */
export function arreteDevis(totalTTC: number, formater: (n: number) => string): string {
  return `Arrêté le présent devis à la somme de : ${nombreEnLettres(totalTTC)} (${formater(totalTTC)}) FRANCS CFA TTC.`;
}

/**
 * Contrôle croisé : la somme des sous-totaux, le total du DQE et le total de la lettre doivent concorder.
 * Renvoie les écarts trouvés (vide si tout concorde).
 */
export function controlerCoherenceOffre(dqe: DqeStructure, totalLettreHT: number): string[] {
  const p: string[] = [];
  const somme = dqe.chapitres.reduce((s, c) => s + c.sousChapitres.reduce((t, x) => t + x.sousTotal, 0), 0);
  if (Math.abs(somme - dqe.totalHT) > 1) p.push(`Somme des sous-totaux (${somme}) différente du total HT du DQE (${dqe.totalHT}).`);
  if (Math.abs(totalLettreHT - dqe.totalHT) > 1) p.push(`Total HT de la lettre (${totalLettreHT}) différent du total HT du DQE (${dqe.totalHT}).`);
  return p;
}
