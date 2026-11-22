// Partie 8 — Groupement d'entreprises (partagé frontend / backend)
import type { CapacitesConsolidees, MembreGroupementSaisi, TypeGroupement } from '@domain/rules/groupement.rules';

export interface MembreGroupementVue extends MembreGroupementSaisi {
  entrepriseId: number;
  estMandataire: boolean;
}

export interface GroupementVue {
  id: number;
  marcheId: number;
  type: TypeGroupement;
  mandataireId: number;
  membres: MembreGroupementVue[];
  capacites: CapacitesConsolidees;
  creeLe: string;
}

export interface NouveauGroupementData {
  type: TypeGroupement;
  membres: MembreGroupementSaisi[];
}
