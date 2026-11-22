// Partie 25.1 — Message d'erreur de chargement (cas particulier : licence non activée)
import { Link } from 'react-router-dom';
import { AlertTriangle, KeyRound, RotateCw } from 'lucide-react';
import { estLicenceRequise } from '@frontend/lib/http';

export function ErreurChargement({ erreur, onReessayer }: { erreur: unknown; onReessayer?: () => void }) {
  if (estLicenceRequise(erreur)) {
    return (
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-orange-500/40 bg-orange-500/10 p-4 text-orange-700 dark:text-orange-300">
        <KeyRound className="h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Licence non activée sur ce poste</p>
          <p className="text-sm opacity-90">Les modules restent verrouillés tant que la licence n’est pas activée.</p>
        </div>
        <Link to="/licence" className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white hover:bg-tk-accent-hover">
          <KeyRound className="h-4 w-4" /> Activer ma licence
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-700 dark:text-red-300">
      <AlertTriangle className="h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Erreur de chargement</p>
        <p className="text-sm opacity-90">{erreur instanceof Error ? erreur.message : String(erreur)}</p>
      </div>
      {onReessayer && (
        <button type="button" onClick={onReessayer} className="inline-flex items-center gap-2 rounded-lg border border-current/40 px-3 py-1.5 text-sm hover:bg-red-500/10">
          <RotateCw className="h-4 w-4" /> Réessayer
        </button>
      )}
    </div>
  );
}
