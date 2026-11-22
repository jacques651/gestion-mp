// Partie 13.3 — Badge d'alerte mercuriale (vert / orange / rouge)
import { CheckCircle2, AlertTriangle, XCircle, HelpCircle } from 'lucide-react';
import type { StatutAlerte } from '@domain/rules';

const STYLES: Record<StatutAlerte, { classes: string; libelle: string; Icone: typeof CheckCircle2 }> = {
  CONFORME: { classes: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', libelle: 'Conforme', Icone: CheckCircle2 },
  OFFRE_BASSE: { classes: 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300', libelle: 'Offre anormalement basse', Icone: AlertTriangle },
  DEPASSEMENT: { classes: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300', libelle: 'Dépassement', Icone: XCircle },
  HORS_MERCURIALE: { classes: 'border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-300', libelle: 'Hors mercuriale', Icone: HelpCircle },
};

export function AlerteStatut({ statut, message }: { statut: StatutAlerte; message?: string }) {
  const { classes, libelle, Icone } = STYLES[statut];
  return (
    <div role="status" className={`flex items-start gap-3 rounded-lg border p-3 ${classes}`}>
      <Icone className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p className="font-semibold">{libelle}</p>
        {message && <p className="text-sm opacity-90">{message}</p>}
      </div>
    </div>
  );
}
