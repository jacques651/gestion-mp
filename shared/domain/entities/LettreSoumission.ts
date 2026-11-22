// Partie 5.1 — Données de la lettre de soumission (partagées frontend / backend)
import type { RegimeImposition } from '@domain/rules/fiscalite.rules';

export interface LettreData {
  entrepriseNom: string;
  entrepriseIfu: string;
  entrepriseAdresse: string;
  entrepriseTelephone: string;
  autoriteContractante: string;
  numeroDao: string;
  objetMarche: string;
  montantHT: number;
  regime: RegimeImposition;
  estFinancementExterieur: boolean;
  montantCaution: number;
  banqueCaution: string;
  validiteJours: number;
  dateDepot: string; // AAAA-MM-JJ
  lieu: string; // ex : Ouagadougou
  signataireNom: string;
  signataireQualite: string;
}
