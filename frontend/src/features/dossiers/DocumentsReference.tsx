// Dossier · documents de référence : le DAO du dossier (un par dossier, obligatoire) et la mercuriale
// qui a servi de guide aux prix (partagée entre dossiers). On les retrouve toujours dans le dossier.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowUpCircle, Database, Download, FileText, Paperclip } from 'lucide-react';
import { lireJson } from '@frontend/lib/http';
import { telechargerFichier } from '@frontend/lib/telechargement';
import { joindreDao, telechargerDao } from '@frontend/features/dossiers/archives.api';

interface VersionResume { id: number; epicentre: string; annee: number; nomFichier: string; importeLe: string; nombreArticles: number; aUnFichier: boolean }
interface References { dao: { nom: string | null; present: boolean }; mercuriale: VersionResume | null; plusRecente: VersionResume | null; utiliserMercuriale: boolean }
const dateFr = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');
const nombre = (n: number) => new Intl.NumberFormat('fr-FR').format(n);

export function DocumentsReference({ marcheId, onChange }: { marcheId: number; onChange?: () => void }) {
  const [r, setR] = useState<References | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const charger = useCallback(() => fetch(`/api/marches/${marcheId}/references`).then((x) => lireJson<References>(x)).then(setR).catch((e) => setErreur((e as Error).message)), [marcheId]);
  useEffect(() => { void charger(); }, [charger]);
  const agir = (p: Promise<unknown>) => void p.then(() => charger()).then(() => onChange?.()).catch((e) => setErreur((e as Error).message));
  if (!r) return null;
  const v = r.mercuriale;
  return (
    <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2">
      {/* DAO du dossier */}
      <div className={`rounded-xl border-2 p-4 ${r.dao.present ? 'border-tk-border bg-tk-card' : 'border-orange-500/60 bg-orange-500/10'}`}>
        <p className="mb-1 flex items-center gap-2 font-semibold"><FileText className="h-5 w-5 text-tk-accent" /> DAO du dossier</p>
        {r.dao.present ? (
          <>
            <p className="text-sm">{r.dao.nom}</p>
            <p className="mb-3 text-xs text-tk-muted">Le dossier d’appel à concurrence qui a servi à monter ce dossier.</p>
            <div className="flex flex-wrap gap-2 text-sm">
              <button type="button" onClick={() => agir(telechargerDao(marcheId, r.dao.nom ?? 'DAO'))} className="inline-flex items-center gap-1 font-semibold text-tk-accent"><Download className="h-4 w-4" /> Télécharger</button>
              <label className="inline-flex cursor-pointer items-center gap-1 text-tk-muted hover:text-tk-accent"><Paperclip className="h-4 w-4" /> Remplacer (l’ancien reste dans l’historique)
                <input type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) agir(joindreDao(marcheId, f)); }} /></label>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 flex items-start gap-2 text-sm text-orange-700 dark:text-orange-300"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Aucun DAO : chaque dossier repose sur son DAO. Joignez-le (PDF ou Word).</p>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-tk-accent px-3 py-1.5 text-sm font-semibold text-white"><Paperclip className="h-4 w-4" /> Joindre le DAO
              <input type="file" accept=".pdf,.docx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) agir(joindreDao(marcheId, f)); }} /></label>
          </>
        )}
      </div>

      {/* Mercuriale qui a servi de guide */}
      <div className="rounded-xl border-2 border-tk-border bg-tk-card p-4">
        <p className="mb-1 flex items-center gap-2 font-semibold"><Database className="h-5 w-5 text-tk-accent" /> Mercuriale de référence</p>
        {!r.utiliserMercuriale && <p className="mb-1 text-xs text-tk-muted">Ce dossier est en prix libres : la mercuriale sert seulement de repère.</p>}
        {v ? (
          <>
            <p className="text-sm">{v.epicentre} {v.annee} · {v.nomFichier}</p>
            <p className="mb-3 text-xs text-tk-muted">Importée le {dateFr(v.importeLe)} · {nombre(v.nombreArticles)} articles · guide des prix de ce dossier (partagée avec les autres dossiers).</p>
            <div className="flex flex-wrap gap-3 text-sm">
              {v.aUnFichier && <button type="button" onClick={() => agir(telechargerFichier(`/api/mercuriale/versions/${v.id}/fichier`, v.nomFichier))} className="inline-flex items-center gap-1 font-semibold text-tk-accent"><Download className="h-4 w-4" /> Télécharger</button>}
              <Link to="/mercuriale" className="text-tk-accent underline">Consulter</Link>
            </div>
          </>
        ) : <p className="text-sm text-tk-muted">Aucune mercuriale importée pour cet épicentre. <Link to="/mercuriale" className="text-tk-accent underline">Importer</Link></p>}
        {r.plusRecente && (
          <div className="mt-3 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 text-sm">
            <p>Une mercuriale plus récente existe : <b>{r.plusRecente.annee}</b>, importée le {dateFr(r.plusRecente.importeLe)}.</p>
            <button type="button" onClick={() => agir(fetch(`/api/marches/${marcheId}/mercuriale`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ versionId: r.plusRecente!.id }) }).then((x) => lireJson(x)))}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white"><ArrowUpCircle className="h-4 w-4" /> L’utiliser pour ce dossier (prix recontrôlés)</button>
          </div>
        )}
      </div>
      {erreur && <p role="alert" className="text-sm text-red-600 dark:text-red-300 lg:col-span-2">{erreur}</p>}
    </div>
  );
}
