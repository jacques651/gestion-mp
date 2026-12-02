// Étape 3 · Détail marché : téléchargement des formulaires de l'entreprise sur papier en-tête
import { FileDown } from 'lucide-react';
import { CODES_FORMULAIRES, type CodeFormulaire } from '@domain/utils/formulaires';
import { telechargerFichier } from '@frontend/lib/telechargement';

export const LIBELLES_FORMULAIRE: Record<CodeFormulaire, string> = {
  RENSEIGNEMENTS: 'Renseignements sur la société', QUALIFICATION: 'Qualification', PERSONNEL: 'Personnel proposé', MARCHES_SIMILAIRES: 'Marchés similaires',
  PLAN_CHARGE: 'Plan de charge', MARCHES_RESILIES: 'Marchés résiliés', LITIGES: 'Litiges', PROVENANCE_MATERIAUX: 'Provenance des matériaux', DECLARATION_GARANTIE: 'Déclaration de garantie', MATERIEL: 'Matériel proposé',
  EMPLOI_EN_COURS: 'Emploi en cours (personnel, matériel)', SOUS_TRAITANCE: 'Sous-traitance envisagée', BANQUES: 'Renseignements sur les banques',
};

const DOCUMENTS: [string, string][] = [['METHODOLOGIE', 'Méthodologie d’exécution'], ['PLANNING', 'Planning d’exécution'], ['ENGAGEMENT_DEONTOLOGIE', 'Engagement de déontologie'], ['PROCURATION', 'Procuration écrite'],
  // Dossier modèle · textes types
  ['ORGANISATION_TRAVAUX', 'Organisation des travaux sur le site'], ['MOBILISATION', 'Programme de mobilisation'], ['METHODOLOGIE_ESSS', 'Méthodologie ESSS'],
  // Projet · documents du schéma (offre technique et offre financière)
  ['PRESENTATION', 'Présentation de l’entreprise'], ['DETERMINATION_PRIX', 'Détermination des prix'], ['PROFORMA', 'Facture pro forma'], ['LISTE_FOURNITURES', 'Liste des fournitures et livraison']];

export function FormulairesEntreprise({ marcheId, onErreur }: { marcheId: number; onErreur: (m: string) => void }) {
  const telecharger = (code?: CodeFormulaire) =>
    telechargerFichier(`/api/marches/${marcheId}/formulaires.pdf${code ? `?code=${code}` : ''}`, `formulaires-${(code ?? 'entreprise').toLowerCase()}.pdf`).catch((e) => onErreur((e as Error).message));
  return (
    <section aria-label="Formulaires de l’entreprise" className="space-y-3 rounded-xl border border-tk-border bg-tk-card p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">Formulaires de l’entreprise</h2>
        <button type="button" onClick={() => void telecharger()} className="ml-auto inline-flex items-center gap-2 rounded-lg bg-tk-accent px-3 py-1.5 text-sm font-semibold text-white">
          <FileDown className="h-4 w-4" /> Tous les formulaires (PDF)
        </button>
      </div>
      <p className="text-xs text-tk-muted">Papier en-tête, référence du dossier et bloc de signature. Les tableaux déclarés « NÉANT » dans la checklist sont remplis automatiquement.</p>
      {/* Documents rédigés par l'entreprise, générés à partir du DAO et des données */}
      <div className="flex flex-wrap gap-2">
        {DOCUMENTS.map(([code, libelle]) => (
          <button key={code} type="button" onClick={() => telechargerFichier(`/api/marches/${marcheId}/documents/${code}.pdf`, `${code.toLowerCase()}.pdf`).catch((e) => onErreur((e as Error).message))}
            className="inline-flex items-center gap-1 rounded-lg border border-tk-accent/50 px-3 py-1.5 text-xs font-semibold text-tk-accent hover:bg-tk-panel">
            <FileDown className="h-3.5 w-3.5" /> {libelle}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {CODES_FORMULAIRES.map((c) => (
          <button key={c} type="button" onClick={() => void telecharger(c)} className="inline-flex items-center gap-1 rounded-lg border border-tk-border px-3 py-1.5 text-xs hover:bg-tk-panel hover:text-tk-accent">
            <FileDown className="h-3.5 w-3.5" /> {LIBELLES_FORMULAIRE[c]}
          </button>
        ))}
      </div>
    </section>
  );
}
