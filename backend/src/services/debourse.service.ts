// Partie 6.3 — Service du simulateur de déboursé sec (le calcul est une règle pure partagée)
import { calculerPrixVente as calcul, validerDebourse, type EntreeDebourse, type ResultatDebourse } from '@domain/rules/debourse.rules';

export type ResultatSimulation = { ok: true; resultat: ResultatDebourse; entree: EntreeDebourse } | { ok: false; erreurs: string[] };

/** Valide la saisie puis calcule DS, prix de revient, prix de vente HT, TVA (calculerTVA) et TTC. */
export function calculerPrixVente(input: Partial<EntreeDebourse>): ResultatSimulation {
  const erreurs = validerDebourse(input);
  if (erreurs.length) return { ok: false, erreurs };
  const entree = input as EntreeDebourse;
  return { ok: true, entree, resultat: calcul(entree) };
}
