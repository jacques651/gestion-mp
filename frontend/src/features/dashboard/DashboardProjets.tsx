// Tableau de bord · création rapide d'un projet (choix de la procédure), statistiques par procédure
// et tableau des projets en cours (progression du dossier, date de dépôt, jours restants).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, FolderPlus, Gavel, Handshake, Mail, PenLine, Receipt, Trophy, Users } from 'lucide-react';
import type { MarcheVue } from '@domain/entities';
import { AIDE_PROCEDURE, TYPES_PROCEDURE, libelleProcedure, type TypeProcedure } from '@domain/rules/procedure.rules';
import { joursRestants, projetsEnCours, statistiquesProjets } from '@domain/rules/tableau-bord.rules';
import type { CompletudeMarche } from '@domain/rules/dossier.rules';
import { nettoyerTexte } from '@domain/utils/texte';
import { getMarches } from '@frontend/features/marches/marches.api';
import { getCompletudes } from '@frontend/features/dossier/checklist.api';

const ICONES: Record<TypeProcedure, typeof Mail> = { ODS: Handshake, CR: Mail, AMI: Users, DPX: Receipt, AO: Gavel, AUTRE: PenLine };
const carte = 'w-full rounded-xl border border-tk-border bg-tk-card p-5';

/** Créer un nouveau projet : la procédure se choisit directement depuis le tableau de bord. */
export function CreerProjetRapide() {
  return (
    <div className={carte}>
      <div className="mb-3 flex items-center gap-2">
        <FolderPlus className="h-5 w-5 text-tk-accent" />
        <h2 className="text-lg font-semibold">Créer un nouveau projet</h2>
        <span className="text-sm text-tk-muted">· choisissez la procédure</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {TYPES_PROCEDURE.map((t) => {
          const Icone = ICONES[t];
          return (
            <Link key={t} to={`/projets/nouveau?procedure=${t}`} title={AIDE_PROCEDURE[t].aide}
              className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-tk-border p-3 text-center transition hover:border-tk-accent hover:bg-[color-mix(in_srgb,var(--tk-accent)_10%,transparent)]">
              <Icone className="h-6 w-6 text-tk-accent" />
              <span className="font-bold">{t === 'AUTRE' ? 'Autres' : t}</span>
              <span className="text-xs leading-tight text-tk-muted">{t === 'AUTRE' ? 'À nommer' : AIDE_PROCEDURE[t].titre}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** Statistiques par procédure et taux de réussite, puis projets en cours avec progression et échéance. */
export function SuiviProjets() {
  const [marches, setMarches] = useState<MarcheVue[] | null>(null);
  const [completudes, setCompletudes] = useState<Map<number, CompletudeMarche>>(new Map());
  useEffect(() => {
    getMarches().then(setMarches).catch(() => setMarches([]));
    getCompletudes().then((c) => setCompletudes(new Map(c.map((x) => [x.marcheId, x])))).catch(() => undefined);
  }, []);
  if (!marches) return null;
  const st = statistiquesProjets(marches);
  const enCours = projetsEnCours(marches);

  return (
    <>
      {/* Statistiques */}
      <div className={carte}>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Trophy className="h-5 w-5 text-tk-accent" /> Mes projets</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[['Total', st.total], ['En cours de montage', st.enCours], ['Déposés, en attente du résultat', st.deposes], ['Taux de réussite', st.tauxReussite === null ? '·' : `${st.tauxReussite} %`]].map(([t, v]) => (
            <div key={t} className="rounded-lg bg-tk-panel p-3">
              <p className="text-2xl font-bold">{v}</p>
              <p className="text-xs text-tk-muted">{t}{t === 'Taux de réussite' && st.attribues + st.nonRetenus ? ` (${st.attribues} attribué${st.attribues > 1 ? 's' : ''} sur ${st.attribues + st.nonRetenus})` : ''}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {st.parProcedure.map((p) => (
            <span key={p.procedure ?? 'aucune'} className={`rounded-full px-3 py-1 text-sm ${p.nombre ? 'bg-[color-mix(in_srgb,var(--tk-accent)_14%,transparent)] font-semibold text-tk-accent' : 'bg-tk-panel text-tk-muted'}`}>
              {p.nombre} {p.procedure ? (p.procedure === 'AUTRE' ? 'autre' + (p.nombre > 1 ? 's' : '') : p.procedure) : 'sans procédure'}
            </span>
          ))}
        </div>
      </div>

      {/* Projets en cours */}
      <div className={carte}>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><CalendarClock className="h-5 w-5 text-tk-accent" /> Projets en cours ({enCours.length})</h2>
        {!enCours.length ? <p className="text-sm text-tk-muted">Aucun projet en cours de montage.</p> : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-tk-border text-tk-muted">
                <tr><th className="p-2">Projet</th><th className="p-2">Procédure</th><th className="w-48 p-2">Progression du dossier</th><th className="p-2">Dépôt</th></tr>
              </thead>
              <tbody>
                {enCours.map((m) => {
                  const c = completudes.get(m.id);
                  const j = joursRestants(m.dateLimiteDepot);
                  const urgence = j === null ? 'text-tk-muted' : j < 0 ? 'bg-red-500/15 text-red-600 dark:text-red-300' : j <= 7 ? 'bg-orange-500/15 text-orange-600 dark:text-orange-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                  return (
                    <tr key={m.id} className="border-b border-tk-border last:border-0">
                      <td className="p-2">
                        <Link to={`/marches/${m.id}`} className="font-semibold hover:text-tk-accent">{nettoyerTexte(m.numeroDao)}</Link>
                        <p className="line-clamp-1 text-xs text-tk-muted">{nettoyerTexte(m.objetMarche)}</p>
                      </td>
                      <td className="p-2">{libelleProcedure(m.typeProcedure, m.procedureAutre)}</td>
                      <td className="p-2">
                        {c ? (
                          <div className="flex items-center gap-2" title={c.aCompleter ? `${c.aCompleter} pièce(s) à compléter` : 'Dossier complet'}>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-tk-panel">
                              <div className={`h-full rounded-full ${c.complet ? 'bg-emerald-500' : 'bg-tk-accent'}`} style={{ width: `${c.pourcentage}%` }} />
                            </div>
                            <span className="w-10 text-right text-xs font-semibold">{c.pourcentage} %</span>
                          </div>
                        ) : <span className="text-xs text-tk-muted">·</span>}
                      </td>
                      <td className="p-2">
                        <span className="block text-xs">{m.dateLimiteDepot ? new Date(m.dateLimiteDepot).toLocaleDateString('fr-FR') : 'Non renseignée'}</span>
                        {j !== null && <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${urgence}`}>{j < 0 ? `Dépassée de ${-j} j` : j === 0 ? 'Aujourd’hui' : `J-${j}`}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
