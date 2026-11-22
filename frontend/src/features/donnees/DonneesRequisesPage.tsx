// Partie 10 du manuel (Checklist) · Données requises pour monter un dossier complet, avec statut et accès direct
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CheckSquare, Clock, XCircle, Loader2, ArrowRight } from 'lucide-react';
import type { EtatDonneesRequises, StatutDonnee } from '@domain/rules/donnees-requises.rules';
import { lireJson } from '@frontend/lib/http';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Explication } from '@frontend/components/Aide';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';

export const getDonneesRequises = () => fetch('/api/donnees-requises').then((r) => lireJson<EtatDonneesRequises>(r));

const STATUT: Record<StatutDonnee, { libelle: string; classes: string; Icone: typeof CheckCircle2 }> = {
  PRESENT: { libelle: 'Présent', classes: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', Icone: CheckCircle2 },
  MANQUANT: { libelle: 'Manquant', classes: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300', Icone: XCircle },
  A_VENIR: { libelle: 'Bientôt', classes: 'border-tk-border bg-tk-panel text-tk-muted', Icone: Clock },
};

export function DonneesRequisesPage({ etatInitial = null }: { etatInitial?: EtatDonneesRequises | null }) {
  const [etat, setEtat] = useState<EtatDonneesRequises | null>(etatInitial);
  const [erreur, setErreur] = useState<unknown>(null);
  const charger = useCallback(() => { setErreur(null); getDonneesRequises().then(setEtat).catch(setErreur); }, []);
  useEffect(() => { if (!etatInitial) charger(); }, [charger, etatInitial]);

  const pct = etat && etat.total ? Math.round((etat.prets / etat.total) * 100) : 0;

  return (
    <div className="max-w-5xl space-y-6">
      <PageBanner titre="Données requises" description="Ce qu’il faut réunir avant de monter le dossier de soumission"
        icone={<CheckSquare className="h-5 w-5" />} />
      <Explication>
        Réunissez ces éléments avant de monter un dossier : quand tout est « Présent », la lettre de soumission et le
        dossier complet peuvent être générés sans saisie supplémentaire. Cliquez sur le bouton d’une ligne pour la compléter.
      </Explication>

      {erreur != null && <ErreurChargement erreur={erreur} onReessayer={charger} />}
      {!etat && erreur == null && <p className="flex items-center gap-2 text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>}

      {etat && (
        <>
          {/* Indicateur global */}
          <section className={`rounded-xl border p-5 ${etat.prets === etat.total ? STATUT.PRESENT.classes : 'border-tk-border bg-tk-card'}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-2xl font-bold">{etat.prets}/{etat.total} éléments prêts</p>
              <p className="text-sm text-tk-muted">{etat.prets === etat.total ? 'Vous pouvez monter le dossier.' : 'Complétez les éléments manquants ci-dessous.'}</p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-tk-panel" role="progressbar" aria-valuemin={0} aria-valuemax={etat.total} aria-valuenow={etat.prets}>
              <div className="h-full rounded-full bg-tk-accent" style={{ width: `${pct}%` }} />
            </div>
          </section>

          {/* Liste des éléments */}
          <ul className="divide-y divide-tk-border overflow-hidden rounded-xl border border-tk-border bg-tk-card">
            {etat.elements.map((e) => {
              const s = STATUT[e.statut];
              return (
                <li key={e.cle} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <span className={`inline-flex w-28 shrink-0 items-center justify-center gap-1.5 rounded-full border px-2 py-1 text-xs font-semibold ${s.classes}`}>
                    <s.Icone className="h-3.5 w-3.5" /> {s.libelle}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{e.titre}</p>
                    <p className="text-sm text-tk-muted">{e.description}</p>
                    <p className="text-sm">{e.detail}</p>
                  </div>
                  {e.lien ? (
                    <Link to={e.lien} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold ${e.statut === 'MANQUANT'
                      ? 'bg-tk-accent text-white hover:bg-tk-accent-hover' : 'border border-tk-border hover:bg-tk-panel hover:text-tk-accent'}`}>
                      {e.statut === 'MANQUANT' ? e.action : 'Voir'} <ArrowRight className="h-4 w-4" />
                    </Link>
                  ) : <span className="shrink-0 text-xs text-tk-muted">{e.action}</span>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
