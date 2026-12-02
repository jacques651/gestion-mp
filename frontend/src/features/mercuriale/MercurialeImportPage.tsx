// Partie 13.4 · Bloc d'import de la mercuriale officielle (XLSX, CSV ou PDF), avec aperçu avant enregistrement
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Upload, Loader2, CheckCircle2, AlertTriangle, Plus, FileSpreadsheet } from 'lucide-react';
import { HistoriqueMercuriales } from '@frontend/features/dossiers/FichiersImportesPage';
import { EPICENTRES } from '@domain/entities';
import { apercuMercuriale, importerMercuriale, type ApercuMercuriale, type ResumeImport } from '@frontend/features/mercuriale/mercuriale.api';
import { useAuth } from '@frontend/contexts/AuthContext';

const TAILLE_MAX = 50 * 1024 * 1024; // 50 Mo
const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const nombre = (n: number) => new Intl.NumberFormat('fr-FR').format(n);
// Libellés internes des colonnes, affichés à côté des intitulés lus dans le fichier
const CHAMPS: [keyof ApercuMercuriale['correspondance'], string][] = [
  ['codeArticle', 'Code'], ['designation', 'Désignation'], ['unite', 'Unité'],
  ['prixMinimum', 'Prix minimum'], ['prixMoyen', 'Prix moyen'], ['prixMaximum', 'Prix maximum'], ['prixUnique', 'Prix unique'],
];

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
  const [apercu, setApercu] = useState<ApercuMercuriale | null>(null);
  const [lectureApercu, setLectureApercu] = useState(false);
  // Bouton « + » : choix du fichier ; historique des imports en bas, rechargé après chaque import
  const entree = useRef<HTMLInputElement>(null);
  const [versionHistorique, setVersionHistorique] = useState(0);

  // Partie 13.4 · Aperçu dès le choix du fichier (rien n'est enregistré)
  async function choisir(f: File | null) {
    setFichier(f);
    setApercu(null);
    setResume(null);
    setErreur(null);
    if (!f || user?.role !== 'ADMIN') return;
    if (f.size > TAILLE_MAX) return setErreur('Fichier trop volumineux (50 Mo maximum).');
    setLectureApercu(true);
    try { setApercu(await apercuMercuriale(f)); } catch (err) { setErreur((err as Error).message); } finally { setLectureApercu(false); }
  }

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setResume(null);
    setErreur(null);
    if (!fichier) return setErreur('Choisissez un fichier .xlsx, .csv ou .pdf.');
    if (fichier.size > TAILLE_MAX) return setErreur('Fichier trop volumineux (50 Mo maximum).');
    setEnCours(true);
    try {
      const r = await importerMercuriale(fichier, epicentre, annee);
      setResume(r);
      if (r.inseres + r.misAJour > 0) onImporte?.(epicentre, annee);
      setVersionHistorique((v) => v + 1);
      setFichier(null); setApercu(null);
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <section className="w-full rounded-xl border border-tk-border bg-tk-card bg-tk-halo p-6">
      <h2 className="text-lg font-semibold">Import de la mercuriale</h2>
      <p className="mb-5 text-sm text-tk-muted">
        Les intitulés de colonnes sont lus tels qu’ils figurent dans le fichier (Code ou N°, Désignation, Unité, Prix minimum, moyen, maximum,
        ou une seule colonne « Prix unitaire HT »). Un aperçu s’affiche avant l’enregistrement. PDF accepté (OCR si scanné, module installé).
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
        <input ref={entree} type="file" accept=".xlsx,.csv,.pdf" className="hidden" onChange={(e) => { void choisir(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="button" disabled={enCours || user?.role !== 'ADMIN'} onClick={() => entree.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-tk-accent px-4 py-2 text-sm font-semibold text-tk-accent disabled:opacity-50">
            <Plus className="h-4 w-4" /> {fichier ? 'Choisir un autre fichier' : 'Importer une mercuriale'}</button>
          {fichier ? <span className="inline-flex items-center gap-1.5 text-sm"><FileSpreadsheet className="h-4 w-4 text-tk-accent" /> {fichier.name}</span>
            : <span className="text-xs text-tk-muted">.xlsx, .csv ou .pdf, 50 Mo maximum</span>}
        </div>
        <div className="sm:col-span-2">
          {fichier && <button type="submit" disabled={enCours || lectureApercu || user?.role !== 'ADMIN' || (apercu !== null && apercu.valides === 0)}
            className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {enCours ? 'Import en cours…' : apercu ? `Confirmer l’import (${nombre(apercu.valides)} articles)` : 'Importer'}
          </button>}
        </div>
      </form>

      {/* Barre de progression indéterminée pendant l'import */}
      {enCours && (
        <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-tk-panel">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-tk-accent" />
        </div>
      )}

      {lectureApercu && <p className="mt-5 flex items-center gap-2 text-sm text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Lecture du fichier…</p>}

      {apercu && !resume && (
        <div className="mt-5 space-y-3">
          <div className="rounded-lg border border-tk-border bg-tk-panel p-3 text-sm">
            <p className="mb-2 font-semibold">Colonnes reconnues</p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {CHAMPS.filter(([k]) => apercu.correspondance[k]).map(([k, libelle]) => (
                <li key={k}><span className="text-tk-muted">{libelle} :</span> « {apercu.correspondance[k]} »</li>
              ))}
            </ul>
            {!apercu.correspondance.codeArticle && <p className="mt-2 text-xs text-tk-muted">Pas de colonne de code : un code est attribué à chaque ligne (L1, L2…).</p>}
            {apercu.correspondance.prixUnique && <p className="mt-1 text-xs text-tk-muted">Une seule colonne de prix : minimum, moyen et maximum prennent la même valeur.</p>}
            <p className="mt-2 text-xs text-tk-muted">{nombre(apercu.total)} lignes lues, {nombre(apercu.valides)} valides{apercu.titre ? ` · ${apercu.titre}` : ''}.</p>
          </div>
          <div className="max-h-80 overflow-auto rounded-lg border border-tk-border">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-tk-card text-tk-muted">
                <tr><th className="p-2">Code</th><th className="p-2">Désignation</th><th className="p-2">Unité</th><th className="p-2 text-right">Min</th><th className="p-2 text-right">Moyen</th><th className="p-2 text-right">Max</th></tr>
              </thead>
              <tbody>
                {apercu.apercu.map((l, i) => (
                  <tr key={i} className="border-t border-tk-border">
                    <td className="p-2">{l.codeArticle}</td><td className="p-2">{l.designation}</td><td className="p-2">{l.unite}</td>
                    <td className="p-2 text-right">{nombre(l.prixMinimum)}</td><td className="p-2 text-right">{nombre(l.prixMoyen)}</td><td className="p-2 text-right">{nombre(l.prixMaximum)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {apercu.erreurs.length > 0 && (
            <ul className="max-h-40 list-disc overflow-y-auto rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 pl-7 text-xs text-orange-700 dark:text-orange-300">
              {apercu.erreurs.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
          )}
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

      {/* Historique des mercuriales : chaque import ajoute une ligne (épicentre, année, fichier, date, articles, état) */}
      <div className="mt-6">
        <HistoriqueMercuriales version={versionHistorique}
          action={user?.role === 'ADMIN' && <button type="button" title="Importer une mercuriale" aria-label="Importer une mercuriale" disabled={enCours} onClick={() => entree.current?.click()}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-tk-accent text-white hover:bg-tk-accent-hover disabled:opacity-60"><Plus className="h-5 w-5" /></button>} />
      </div>
    </section>
  );
}
