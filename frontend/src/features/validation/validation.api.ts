// Lot 4 · API équipe et circuit de validation
import type { EtapeHistorique, EtatValidation } from '@domain/rules/validation.rules';
import { lireJson } from '@frontend/lib/http';

export interface Membre { id: number; nom: string | null; email: string; gestionnaire: boolean; doitChangerMotDePasse: boolean }
export interface Circuit { niveaux: number; validateurs: Record<number, number[]> }
export interface EtatDossierValidation {
  etat: EtatValidation; niveau: number; niveaux: number; historique: EtapeHistorique[]; attendus: string[];
  peutSoumettre: boolean; peutValider: boolean; peutRenvoyer: boolean; raison: string | null;
}
const json = (method: string, d: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });

export const getEquipe = () => fetch('/api/equipe').then((r) => lireJson<{ membres: Membre[]; gestionnaire: boolean }>(r));
export const ajouterMembre = (d: { nom: string; email: string; motDePasse: string }) => fetch('/api/equipe', json('POST', d)).then((r) => lireJson<Membre[]>(r));
export const getCircuit = () => fetch('/api/validation/circuit').then((r) => lireJson<Circuit>(r));
export const enregistrerCircuit = (c: Circuit) => fetch('/api/validation/circuit', json('PUT', c)).then((r) => lireJson<Circuit>(r));
export const getValidation = (m: number) => fetch(`/api/marches/${m}/validation`).then((r) => lireJson<EtatDossierValidation>(r));
export const decider = (m: number, action: 'soumettre' | 'valider' | 'renvoyer', commentaire?: string) =>
  fetch(`/api/marches/${m}/validation/${action}`, json('POST', { commentaire })).then((r) => lireJson<EtatDossierValidation>(r));
export const getAValider = () => fetch('/api/validation/a-valider').then((r) => lireJson<{ marcheId: number; numeroDao: string; objet: string; niveau: number; niveaux: number }[]>(r));
