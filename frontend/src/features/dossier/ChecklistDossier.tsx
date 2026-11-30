// Étape 1 · Détail marché : complétude du dossier, et pour chaque pièce son statut et l'action pour la compléter
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, FileDown, Paperclip, X } from 'lucide-react';
import { LIBELLES_PARTIE, type ChecklistDossier as Checklist, type ElementChecklist, type PartieDossier, type StatutPieceDossier } from '@domain/rules/dossier.rules';
import { annulerPiece, getChecklist, joindrePiece, marquerPiece, telechargerPiece } from '@frontend/features/dossier/checklist.api';

const PASTILLE: Record<StatutPieceDossier, { classes: string; libelle: string }> = {
  OK: { classes: 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300', libelle: 'OK' },
  NEANT: { classes: 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300', libelle: 'NÉANT' },
  A_COMPLETER: { classes: 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-300', libelle: 'À compléter' },
  EXPIREE: { classes: 'border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300', libelle: 'Expirée' },
  NON_EXIGEE: { classes: 'border-slate-400/50 text-slate-500', libelle: 'Non exigée' },
};

/** Barre de complétude : verte si complet, orange sinon. */
export function BandeauCompletude({ c, ouvert, onBasculer }: { c: Checklist; ouvert: boolean; onBasculer: () => void }) {
  return (
    <button type="button" onClick={onBasculer} aria-expanded={ouvert}
      className={`flex w-full flex-wrap items-center gap-3 rounded-xl border p-3 text-left text-sm ${c.complet ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-orange-500/40 bg-orange-500/10'}`}>
      {c.complet ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <AlertTriangle className="h-5 w-5 text-orange-600" />}
      <span className="font-semibold">Dossier complet à {c.pourcentage} %</span>
      <span>{c.complet ? 'Toutes les pièces sont en ordre.' : `${c.aCompleter} pièce${c.aCompleter > 1 ? 's' : ''} à compléter`}</span>
      <span className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-tk-panel"><span className={`block h-full ${c.complet ? 'bg-emerald-500' : 'bg-orange-500'}`} style={{ width: `${c.pourcentage}%` }} /></span>
      {ouvert ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
    </button>
  );
}

function LignePiece({ e, marcheId, onMaj, onErreur }: { e: ElementChecklist; marcheId: number; onMaj: (c: Checklist) => void; onErreur: (m: string) => void }) {
  const [date, setDate] = useState('');
  const agir = (p: Promise<Checklist>) => void p.then(onMaj).catch((err) => onErreur((err as Error).message));
  const fait = e.statut === 'OK' || e.statut === 'NEANT';
  return (
    <li className="flex flex-wrap items-center gap-2 border-b border-tk-border py-2 text-sm last:border-0">
      <span className={`w-24 shrink-0 rounded-full border px-2 py-0.5 text-center text-xs font-semibold ${PASTILLE[e.statut].classes}`}>{PASTILLE[e.statut].libelle}</span>
      <span className="min-w-48 flex-1">
        <span className={fait ? '' : 'font-semibold'}>{e.libelle}</span>
        {e.message && <span className="block text-xs text-tk-muted">{e.message}</span>}
        {e.nomOrigine && <span className="block text-xs text-tk-muted">Fichier : {e.nomOrigine}</span>}
      </span>
      <span className="flex flex-wrap items-center gap-2 text-xs">
        {e.nature === 'GENEREE' && !fait && e.lien && <Link to={e.lien} className="text-tk-accent underline">Compléter</Link>}
        {/* Document généré : l'entreprise peut le remplacer par son propre fichier */}
        {e.nature === 'GENEREE' && e.remplacable && e.statut !== 'NON_EXIGEE' && (
          <>
            <label className="inline-flex cursor-pointer items-center gap-1 text-tk-accent"><Paperclip className="h-3.5 w-3.5" /> {e.nomOrigine ? 'Remplacer' : 'Remplacer par mon document'}
              <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(x) => { const f = x.target.files?.[0]; x.target.value = ''; if (f) agir(joindrePiece(marcheId, e.code, f)); }} /></label>
            {e.nomOrigine && <button type="button" onClick={() => void telechargerPiece(marcheId, e.code, e.nomOrigine!)} className="inline-flex items-center gap-1 text-tk-accent"><FileDown className="h-3.5 w-3.5" /> Voir</button>}
          </>
        )}
        {e.nature !== 'GENEREE' && e.statut !== 'NON_EXIGEE' && (
          <>
            {e.code === 'GARANTIE' && <input aria-label="Date d’expiration" type="date" className="rounded border border-tk-border bg-tk-panel px-1 py-0.5" value={date} onChange={(x) => setDate(x.target.value)} />}
            <label className="inline-flex cursor-pointer items-center gap-1 text-tk-accent"><Paperclip className="h-3.5 w-3.5" /> {e.nomOrigine ? 'Remplacer' : 'Joindre'}
              <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(x) => { const f = x.target.files?.[0]; x.target.value = ''; if (f) agir(joindrePiece(marcheId, e.code, f, date || undefined)); }} /></label>
            {e.nomOrigine && <button type="button" onClick={() => void telechargerPiece(marcheId, e.code, e.nomOrigine!)} className="inline-flex items-center gap-1 text-tk-accent"><FileDown className="h-3.5 w-3.5" /> Voir</button>}
            {e.nature === 'NEANT' && e.statut !== 'NEANT' && <button type="button" onClick={() => agir(marquerPiece(marcheId, e.code, 'NEANT'))} className="rounded border border-tk-border px-2 py-0.5 hover:bg-tk-panel">NÉANT</button>}
            {e.statut !== 'OK' && e.statut !== 'NEANT' && <button type="button" onClick={() => agir(marquerPiece(marcheId, e.code, 'NON_EXIGEE'))} className="rounded border border-tk-border px-2 py-0.5 hover:bg-tk-panel">Non exigée</button>}
          </>
        )}
        {(e.statut === 'NEANT' || e.statut === 'NON_EXIGEE' || e.nomOrigine) && (
          <button type="button" title="Annuler ce choix" onClick={() => agir(annulerPiece(marcheId, e.code))} className="text-tk-muted hover:text-red-500"><X className="h-4 w-4" /></button>
        )}
      </span>
    </li>
  );
}

/** Liste des pièces par partie (affichée sous le bandeau). */
export function ListePieces({ c, marcheId, onMaj, onErreur }: { c: Checklist; marcheId: number; onMaj: (c: Checklist) => void; onErreur: (m: string) => void }) {
  const parties = [...new Set(c.elements.map((e) => e.partie))] as PartieDossier[];
  return (
    <div className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-4 lg:grid-cols-2">
      {parties.map((p) => (
        <div key={p}>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-tk-muted">{LIBELLES_PARTIE[p]}</p>
          <ul>{c.elements.filter((e) => e.partie === p).map((e) => <LignePiece key={e.code} e={e} marcheId={marcheId} onMaj={onMaj} onErreur={onErreur} />)}</ul>
        </div>
      ))}
    </div>
  );
}

/** Bloc complet du Détail marché ; « version » change quand les données du marché changent (rechargement). */
export function ChecklistDossier({ marcheId, version, initiale }: { marcheId: number; version?: unknown; initiale?: Checklist }) {
  const [c, setC] = useState<Checklist | null>(initiale ?? null);
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const charger = useCallback(() => getChecklist(marcheId).then(setC).catch((e) => setErreur((e as Error).message)), [marcheId]);
  useEffect(() => { if (!initiale) void charger(); }, [charger, version, initiale]);
  if (!c) return erreur ? <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p> : null;
  return (
    <section aria-label="Complétude du dossier" className="space-y-3">
      <BandeauCompletude c={c} ouvert={ouvert} onBasculer={() => setOuvert((o) => !o)} />
      {ouvert && <ListePieces c={c} marcheId={marcheId} onMaj={setC} onErreur={setErreur} />}
      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
    </section>
  );
}
