// Lot 4 · Circuit de validation : règles pures (qui peut soumettre, valider ou renvoyer un dossier)
export type EtatValidation = 'MONTAGE' | 'EN_VALIDATION' | 'VALIDE';
export type Decision = 'SOUMIS' | 'VALIDE' | 'RENVOYE';

export interface EtapeHistorique { niveau: number; utilisateurId: number | null; nom: string | null; decision: Decision; commentaire: string | null; creeLe: string }

export interface DroitsValidation { peutSoumettre: boolean; peutValider: boolean; peutRenvoyer: boolean; raison: string | null }

/**
 * Droits de l'utilisateur sur le dossier :
 * - soumettre : en montage, circuit configuré (2 ou 3 niveaux) ;
 * - valider / renvoyer : validateur du niveau en cours, qui n'a ni soumis ni déjà validé ce cycle (personnes distinctes).
 */
export function droitsValidation(p: {
  etat: EtatValidation; niveau: number; niveaux: number; utilisateurId: number;
  validateursNiveau: number[]; cycle: EtapeHistorique[];
}): DroitsValidation {
  if (p.niveaux < 2) return { peutSoumettre: false, peutValider: false, peutRenvoyer: false, raison: 'Circuit de validation non configuré (Fiche de l’entreprise › Équipe, validation et signature).' };
  if (p.etat === 'MONTAGE') return { peutSoumettre: true, peutValider: false, peutRenvoyer: false, raison: null };
  if (p.etat === 'VALIDE') return { peutSoumettre: false, peutValider: false, peutRenvoyer: false, raison: 'Dossier validé à tous les niveaux.' };
  if (!p.validateursNiveau.includes(p.utilisateurId)) return { peutSoumettre: false, peutValider: false, peutRenvoyer: false, raison: `En attente du niveau ${p.niveau} : vous n’en êtes pas validateur.` };
  if (p.cycle.some((h) => h.utilisateurId === p.utilisateurId && (h.decision === 'SOUMIS' || h.decision === 'VALIDE'))) {
    return { peutSoumettre: false, peutValider: false, peutRenvoyer: true, raison: 'Vous avez déjà soumis ou validé ce dossier : un autre validateur doit le relire.' };
  }
  return { peutSoumettre: false, peutValider: true, peutRenvoyer: true, raison: null };
}

/** Cycle en cours : décisions depuis la dernière soumission (un renvoi clôt le cycle précédent). */
export function cycleCourant(historique: EtapeHistorique[]): EtapeHistorique[] {
  const i = historique.map((h) => h.decision).lastIndexOf('SOUMIS');
  return i < 0 ? [] : historique.slice(i);
}

export const LIBELLES_ETAT: Record<EtatValidation, string> = { MONTAGE: 'En montage', EN_VALIDATION: 'En validation', VALIDE: 'Validé' };
