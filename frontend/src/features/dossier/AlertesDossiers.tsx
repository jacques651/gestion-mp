// Étape 1 · Tableau de bord : dossiers incomplets dont la date limite est proche (7 jours au plus)
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import type { MarcheVue } from '@domain/entities';
import type { CompletudeMarche } from '@domain/rules/dossier.rules';
import { echeance } from '@domain/rules/filtres-soumissions.rules';
import { getMarches } from '@frontend/features/marches/marches.api';
import { getCompletudes } from '@frontend/features/dossier/checklist.api';
import { PastilleCompletude } from '@frontend/features/dossier/PastilleCompletude';

/** Marchés urgents (date limite dans 7 jours au plus) dont le dossier est incomplet, du plus proche au plus lointain. */
export function dossiersUrgentsIncomplets(marches: MarcheVue[], completudes: CompletudeMarche[], maintenant = new Date()) {
  const c = new Map(completudes.map((x) => [x.marcheId, x]));
  return marches.filter((m) => echeance(m.dateLimiteDepot, maintenant) === 'URGENT' && c.get(m.id)?.complet === false)
    .sort((a, b) => (a.dateLimiteDepot ?? '').localeCompare(b.dateLimiteDepot ?? '')).map((m) => ({ marche: m, completude: c.get(m.id)! }));
}

export function AlertesDossiers() {
  const [urgents, setUrgents] = useState<ReturnType<typeof dossiersUrgentsIncomplets>>([]);
  useEffect(() => { Promise.all([getMarches(), getCompletudes()]).then(([m, c]) => setUrgents(dossiersUrgentsIncomplets(m, c))).catch(() => setUrgents([])); }, []);
  if (!urgents.length) return null;
  return (
    <div role="alert" className="w-full rounded-xl border border-orange-500/40 bg-orange-500/10 p-4">
      <p className="mb-2 flex items-center gap-2 font-semibold text-orange-700 dark:text-orange-300"><AlertTriangle className="h-5 w-5" /> {urgents.length} dossier{urgents.length > 1 ? 's' : ''} incomplet{urgents.length > 1 ? 's' : ''} à déposer dans moins de 7 jours</p>
      <ul className="space-y-1 text-sm">
        {urgents.map(({ marche: m, completude }) => (
          <li key={m.id} className="flex flex-wrap items-center gap-2">
            <Link to={`/marches/${m.id}`} className="font-semibold text-tk-accent underline">{m.numeroDao}</Link>
            <span className="text-tk-muted">{m.dateLimiteDepot ? `dépôt le ${new Date(m.dateLimiteDepot).toLocaleDateString('fr-FR')}` : 'date de dépôt non renseignée'}</span>
            <PastilleCompletude c={completude} />
          </li>
        ))}
      </ul>
    </div>
  );
}
