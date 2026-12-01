// Lot 4 · Validation d'un dossier : état, niveaux, historique, et actions (soumettre, valider, renvoyer avec commentaire)
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, CircleDot, Loader2, MessageSquareWarning, Send, ShieldCheck, Undo2 } from 'lucide-react';
import { LIBELLES_ETAT } from '@domain/rules/validation.rules';
import { decider, getAValider, getValidation, type EtatDossierValidation } from '@frontend/features/validation/validation.api';

const DECISIONS = { SOUMIS: 'a soumis le dossier', VALIDE: 'a validé', RENVOYE: 'a renvoyé au montage' } as const;

export function ValidationProjet({ marcheId, onChange }: { marcheId: number; onChange?: () => void }) {
  const [e, setE] = useState<EtatDossierValidation | null>(null);
  const [commentaire, setCommentaire] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { getValidation(marcheId).then(setE).catch(() => setE(null)); }, [marcheId]);
  if (!e) return null;
  const agir = async (action: 'soumettre' | 'valider' | 'renvoyer') => {
    setEnCours(true); setErreur(null);
    try { setE(await decider(marcheId, action, commentaire.trim() || undefined)); setCommentaire(''); onChange?.(); } catch (err) { setErreur((err as Error).message); } finally { setEnCours(false); }
  };
  if (e.niveaux < 2) {
    return (
      <div className="flex w-full flex-wrap items-center gap-3 rounded-xl border border-tk-border bg-tk-card p-4 text-sm">
        <ShieldCheck className="h-5 w-5 text-tk-muted" />
        <span className="flex-1 text-tk-muted">Circuit de validation non configuré : le dossier final peut être produit sans relecture.</span>
        <Link to="/parametres/validation" className="font-semibold text-tk-accent underline">Configurer 2 ou 3 validations</Link>
      </div>
    );
  }
  const etapes = [{ titre: 'Montage', fait: e.etat !== 'MONTAGE' },
    ...Array.from({ length: e.niveaux }, (_, i) => ({ titre: `Validation ${i + 1}`, fait: e.etat === 'VALIDE' || (e.etat === 'EN_VALIDATION' && e.niveau > i + 1) }))];
  const enCoursIndex = e.etat === 'MONTAGE' ? 0 : e.etat === 'EN_VALIDATION' ? e.niveau : -1;
  const dernierRenvoi = [...e.historique].reverse().find((h) => h.decision === 'RENVOYE');
  return (
    <div className={`w-full rounded-xl border-2 p-5 ${e.etat === 'VALIDE' ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-tk-accent/50 bg-tk-card'}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-tk-accent" /><h2 className="text-lg font-semibold">Validation du dossier</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.etat === 'VALIDE' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : e.etat === 'EN_VALIDATION' ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : 'bg-orange-500/15 text-orange-700 dark:text-orange-300'}`}>
          {LIBELLES_ETAT[e.etat]}{e.etat === 'EN_VALIDATION' ? ` · niveau ${e.niveau} sur ${e.niveaux}` : ''}</span>
      </div>
      <ol className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        {etapes.map((x, i) => {
          const Icone = x.fait ? CheckCircle2 : i === enCoursIndex ? CircleDot : Circle;
          return <li key={x.titre} className="flex items-center gap-1.5"><Icone className={`h-4 w-4 ${x.fait ? 'text-emerald-500' : i === enCoursIndex ? 'text-sky-500' : 'text-tk-muted'}`} />{x.titre}{i < etapes.length - 1 && <span className="mx-1 text-tk-muted">→</span>}</li>;
        })}
      </ol>
      {e.etat === 'EN_VALIDATION' && e.attendus.length > 0 && <p className="mb-2 text-sm text-tk-muted">En attente de : {e.attendus.join(', ')}</p>}
      {e.etat === 'MONTAGE' && dernierRenvoi && (
        <p className="mb-3 flex items-start gap-2 rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 text-sm"><MessageSquareWarning className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
          <span><b>{dernierRenvoi.nom ?? 'Un validateur'}</b> a renvoyé le dossier : {dernierRenvoi.commentaire}</span></p>
      )}
      {e.raison && !e.peutSoumettre && !e.peutValider && e.etat !== 'VALIDE' && <p className="mb-2 text-sm text-tk-muted">{e.raison}</p>}
      {erreur && <p role="alert" className="mb-2 text-sm text-red-600 dark:text-red-300">{erreur}</p>}
      {(e.peutValider || e.peutRenvoyer) && <textarea aria-label="Commentaire" rows={2} className="mb-2 w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-sm" placeholder="Commentaire (obligatoire pour renvoyer : ce qu’il faut corriger)" value={commentaire} onChange={(x) => setCommentaire(x.target.value)} />}
      <div className="flex flex-wrap gap-2">
        {e.peutSoumettre && <button type="button" disabled={enCours} onClick={() => void agir('soumettre')} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Soumettre à validation</button>}
        {e.peutValider && <button type="button" disabled={enCours} onClick={() => void agir('valider')} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><CheckCircle2 className="h-4 w-4" /> Valider (niveau {e.niveau})</button>}
        {e.peutRenvoyer && <button type="button" disabled={enCours || commentaire.trim().length < 3} onClick={() => void agir('renvoyer')} className="inline-flex items-center gap-2 rounded-lg border border-orange-500 px-4 py-2 text-sm font-semibold text-orange-700 disabled:opacity-50 dark:text-orange-300"><Undo2 className="h-4 w-4" /> Renvoyer au montage</button>}
      </div>
      {e.historique.length > 0 && (
        <details className="mt-3 text-sm"><summary className="cursor-pointer text-tk-muted">Historique ({e.historique.length})</summary>
          <ul className="mt-2 space-y-1">
            {e.historique.map((h, i) => (
              <li key={i} className="text-tk-muted"><span className="text-tk-text">{new Date(h.creeLe).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span> · <b>{h.nom ?? '·'}</b> {DECISIONS[h.decision]}
                {h.decision === 'VALIDE' ? ` le niveau ${h.niveau}` : ''}{h.commentaire ? ` : « ${h.commentaire} »` : ''}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Tableau de bord · dossiers qui attendent ma validation. */
export function DossiersAValider() {
  const [l, setL] = useState<Awaited<ReturnType<typeof getAValider>>>([]);
  useEffect(() => { getAValider().then(setL).catch(() => setL([])); }, []);
  if (!l.length) return null;
  return (
    <div className="w-full rounded-xl border-2 border-sky-500/50 bg-sky-500/10 p-4">
      <p className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-sky-600 dark:text-sky-300" /> {l.length} dossier{l.length > 1 ? 's' : ''} à valider</p>
      <ul className="space-y-1 text-sm">
        {l.map((d) => <li key={d.marcheId}><Link to={`/marches/${d.marcheId}`} className="font-semibold text-tk-accent underline">{d.numeroDao}</Link> <span className="text-tk-muted">· {d.objet.slice(0, 80)} · niveau {d.niveau} sur {d.niveaux}</span></li>)}
      </ul>
    </div>
  );
}
