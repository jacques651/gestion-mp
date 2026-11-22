// Partie 13.4 · Bloc d'import de la mercuriale officielle (XLSX / CSV)
import { useEffect, useState, type FormEvent } from 'react';
import { Upload, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { EPICENTRES } from '@domain/entities';
import { importerMercuriale, type ResumeImport } from '@frontend/features/mercuriale/mercuriale.api';
import { useAuth } from '@frontend/contexts/AuthContext';

const TAILLE_MAX = 10 * 1024 * 1024;
const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const nombre = (n: number) => new Intl.NumberFormat('fr-FR').format(n);

type Props = { epicentreInitial?: string; anneeInitiale?: number; onImporte?: (epicentre: string, annee: number) => void };

export function MercurialeImportPage({ epicentreInitial, anneeInitiale, onImporte }: Props = {}) {
  const { user } = useAuth();
  const [epicentre, setEpicentre] = useState<string>(epicentreInitial ?? EPICENTRES[0]);
  const [annee, setAnnee] = useState(anneeInitiale ?? new Date().getFullYear());
  // Suit la mercuriale choisie dans le tableau au-dessus
  useEffect(() => { if (epicentreInitial) setEpicentre(epicentreInitial); }, [epicentreInitial]);
  useEffect(() => { if (anneeInitiale) setAnnee(anneeInitiale); }, [anneeInitiale]);
  const [fichier, setFichier] = useState<File | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [resume, setResume] = useState<ResumeImport | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setResume(null);
    setErreur(null);
    if (!fichier) return setErreur('Choisissez un fichier .xlsx ou .csv.');
    if (fichier.size > TAILLE_MAX) return setErreur('Fichier trop volumineux (10 Mo maximum).');
    setEnCours(true);
    try {
      const r = await importerMercuriale(fichier, epicentre, annee);
      setResume(r);
      if (r.inseres + r.misAJour > 0) onImporte?.(epicentre, annee);
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <section className="max-w-3xl rounded-xl border border-tk-border bg-tk-card bg-tk-halo p-6">
      <h2 className="text-lg font-semibold">Import de la mercuriale</h2>
      <p className="mb-5 text-sm text-tk-muted">
        Colonnes attendues : Code Article, Désignation, Unité, Prix Minimum, Prix Moyen, Prix Maximum.
        Les articles existants (même code, épicentre et année) sont mis à jour. Le fichier doit correspondre à l’épicentre
        et à l’année choisis : si son nom ou son titre cite une autre année ou un autre épicentre, l’import est refusé.
      </p>

      {user?.role !== 'ADMIN' && (
        <p className="mb-4 rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 text-sm text-orange-700 dark:text-orange-300">
          La mercuriale est un référentiel commun : seul un administrateur peut l'importer.
        </p>
      )}
      <form onSubmit={soumettre} className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-tk-muted">
          Épicentre
          <select className={`${champ} mt-1`} value={epicentre} onChange={(e) => setEpicentre(e.target.value)}>
            {EPICENTRES.map((ep) => <option key={ep}>{ep}</option>)}
          </select>
        </label>
        <label className="text-sm text-tk-muted">
          Année de la mercuriale
          <input type="number" min={2000} max={2100} className={`${champ} mt-1`} value={annee}
            onChange={(e) => setAnnee(Number(e.target.value))} />
        </label>
        <label className="text-sm text-tk-muted sm:col-span-2">
          Fichier (.xlsx ou .csv, 10 Mo maximum)
          <input type="file" accept=".xlsx,.csv" className={`${champ} mt-1 file:mr-3 file:rounded-md file:border-0 file:bg-tk-accent file:px-3 file:py-1 file:text-white`}
            onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={enCours || user?.role !== 'ADMIN'}
            className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {enCours ? 'Import en cours…' : 'Importer'}
          </button>
        </div>
      </form>

      {/* Barre de progression indéterminée pendant l'import */}
      {enCours && (
        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-tk-panel">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-tk-accent" />
        </div>
      )}

      {erreur && <p className="mt-5 text-sm text-red-600 dark:text-red-300">{erreur}</p>}

      {resume && (
        <div className="mt-5 space-y-3">
          <div className="flex items-start gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <p>
              {nombre(resume.total)} lignes lues : {nombre(resume.inseres)} articles importés,{' '}
              {nombre(resume.misAJour)} mis à jour, {nombre(resume.erreurs.length)} en erreur.
            </p>
          </div>
          {resume.erreurs.length > 0 && (
            <div className="rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 text-orange-700 dark:text-orange-300">
              <p className="mb-2 flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> Lignes ignorées</p>
              <ul className="max-h-64 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
                {resume.erreurs.map((m, i) => <li key={i}>{m}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
