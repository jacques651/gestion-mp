// Lot 7 · API du laboratoire de prix
import type { CalculPrix, EntreePrix, TauxCategorie } from '@domain/rules/laboratoire-prix.rules';
import { lireJson } from '@frontend/lib/http';

export interface LigneLaboratoire {
  ligneId: number; numItem: string; designation: string; unite: string | null; quantite: number; prixActuel: number;
  entree: EntreePrix | null; categorieProposee: string; calcul: CalculPrix | null;
}
const json = (method: string, d: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });

export const getLaboratoire = (marcheId: number) => fetch(`/api/marches/${marcheId}/laboratoire`).then((r) => lireJson<{ taux: TauxCategorie[]; lignes: LigneLaboratoire[] }>(r));
export const enregistrerPrixLigne = (marcheId: number, ligneId: number, e: EntreePrix) =>
  fetch(`/api/marches/${marcheId}/laboratoire/${ligneId}`, json('PUT', e)).then((r) => lireJson<LigneLaboratoire>(r));
export const enregistrerTaux = (t: TauxCategorie) => fetch('/api/laboratoire/taux', json('PUT', t)).then((r) => lireJson<TauxCategorie[]>(r));
