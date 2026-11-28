// Partie 5 (refonte) · Barre de filtres de la page Soumissions
import type { FiltresSoumissions as Filtres } from '@domain/rules/filtres-soumissions.rules';

const champ = 'rounded-lg border border-tk-border bg-tk-panel px-3 py-1.5 text-sm text-tk-text outline-none focus:border-tk-accent';

interface Props {
  valeur: Filtres; onChange: (f: Filtres) => void; statuts: string[]; autorites: string[]; nombre: number; total: number;
  /** Étape 1 · Dossiers incomplets seulement */
  incompletsSeuls?: boolean; onIncompletsSeuls?: (v: boolean) => void;
}

export function FiltresSoumissions({ valeur, onChange, statuts, autorites, nombre, total, incompletsSeuls, onIncompletsSeuls }: Props) {
  const maj = (k: keyof Filtres) => (e: { target: { value: string } }) => onChange({ ...valeur, [k]: e.target.value });
  const actif = Object.values(valeur).some(Boolean);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-tk-border bg-tk-card p-3" role="search" aria-label="Filtres des soumissions">
      <select aria-label="Statut" className={champ} value={valeur.statut ?? ''} onChange={maj('statut')}>
        <option value="">Tous les statuts</option>{statuts.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <select aria-label="Type" className={champ} value={valeur.type ?? ''} onChange={maj('type')}>
        <option value="">Tous les types</option><option value="TRAVAUX">Travaux</option><option value="FOURNITURES">Fournitures</option><option value="SERVICES">Services</option>
      </select>
      <select aria-label="Date limite" className={champ} value={valeur.echeance ?? ''} onChange={maj('echeance')}>
        <option value="">Toutes les dates</option><option value="URGENT">Urgent (7 jours)</option><option value="A_VENIR">À venir</option><option value="DEPASSEE">Dépassée</option>
      </select>
      <select aria-label="Autorité contractante" className={`${champ} max-w-xs`} value={valeur.autorite ?? ''} onChange={maj('autorite')}>
        <option value="">Toutes les autorités</option>{autorites.map((a) => <option key={a} value={a}>{a}</option>)}
      </select>
      {onIncompletsSeuls && (
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={!!incompletsSeuls} onChange={(e) => onIncompletsSeuls(e.target.checked)} /> Incomplets</label>
      )}
      {actif && <button type="button" onClick={() => onChange({})} className="text-sm text-tk-accent underline">Effacer</button>}
      <span className="ml-auto text-xs text-tk-muted">{nombre} / {total} marché{total > 1 ? 's' : ''}</span>
    </div>
  );
}
