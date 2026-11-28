// Étape 1 · Pastille de complétude d'un dossier (liste des soumissions, tableau de bord)
import type { CompletudeMarche } from '@domain/rules/dossier.rules';

export function PastilleCompletude({ c }: { c: CompletudeMarche }) {
  return (
    <span title={c.complet ? 'Dossier complet' : `${c.aCompleter} pièce(s) à compléter`}
      className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${c.complet ? 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300' : 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-300'}`}>
      {c.complet ? 'Complet' : `${c.pourcentage} % · ${c.aCompleter} à compléter`}
    </span>
  );
}
