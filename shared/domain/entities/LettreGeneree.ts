// Partie 5 du manuel · Lettre de soumission générée (journal affiché sur la page « Lettres »)
export interface LettreGeneree {
  id: number;
  marcheId: number;
  numeroDao: string;
  objetMarche: string;
  validiteJours: number;
  lieu: string;
  signataireNom: string | null;
  qualiteSignataire: string | null;
  financementExterieur: boolean;
  totalTTC: number;
  creeLe: string; // ISO
}
