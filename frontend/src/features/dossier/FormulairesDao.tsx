// Formulaires de la Section III au modèle du DAO : pour chaque formulaire fourni par le DAO, les champs entre crochets
// (pré-remplis depuis la fiche et le marché) à vérifier ou compléter, et l'aperçu du formulaire tel qu'il sera imprimé.
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, Loader2, Save } from 'lucide-react';
import { lireJson } from '@frontend/lib/http';

interface FormulaireDao { code: string; titre: string; champs: { champ: string; valeur: string; propose: string }[]; apercu: string[]; vides: number }
const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-sm text-tk-text outline-none focus:border-tk-accent';

export function FormulairesDao({ marcheId }: { marcheId: number }) {
  const [liste, setListe] = useState<FormulaireDao[] | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { fetch(`/api/marches/${marcheId}/formulaires-dao`).then((r) => lireJson<FormulaireDao[]>(r)).then((l) => { setListe(l); setCode(l[0]?.code ?? null); }).catch(() => setListe([])); }, [marcheId]);
  const actuel = liste?.find((f) => f.code === code) ?? null;
  useEffect(() => { if (actuel) setValeurs(Object.fromEntries(actuel.champs.map((c) => [c.champ, c.valeur]))); }, [actuel?.code, liste]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!liste) return null;
  if (!liste.length) return <p className="text-sm text-tk-muted">Aucun formulaire à crochets repris du DAO pour l’instant (cliquez sur « Lire le DAO »).</p>;
  const enregistrer = async () => {
    if (!actuel) return;
    setEnCours(true); setMessage(null);
    try { setListe(await lireJson<FormulaireDao[]>(await fetch(`/api/marches/${marcheId}/formulaires-dao/${actuel.code}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ valeurs }) }))); setMessage('Formulaire enregistré.'); }
    catch (e) { setMessage((e as Error).message); } finally { setEnCours(false); }
  };
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 font-semibold"><FileText className="h-4 w-4 text-tk-accent" /> Formulaires du DAO : champs entre crochets</p>
      <div role="tablist" className="flex flex-wrap gap-2">
        {liste.map((f) => (
          <button key={f.code} type="button" role="tab" aria-selected={f.code === code} onClick={() => { setCode(f.code); setMessage(null); }}
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs ${f.code === code ? 'border-tk-accent bg-tk-accent/10 font-semibold text-tk-accent' : 'border-tk-border'}`}>
            {f.vides ? <AlertTriangle className="h-3.5 w-3.5 text-orange-500" /> : <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />} {f.titre.slice(0, 60)}
          </button>
        ))}
      </div>
      {actuel && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,26rem)_1fr]">
          <div className="space-y-2">
            {actuel.champs.filter((c) => !/^cocher|signature\b/i.test(c.champ)).map((c) => (
              <div key={c.champ} className="text-sm">
                <p className="text-tk-text">[{c.champ}]</p>
                <textarea aria-label={c.champ} rows={(valeurs[c.champ] ?? '').length > 60 ? 2 : 1} className={`${champ} mt-1 ${valeurs[c.champ]?.trim() ? '' : 'border-orange-500/60'}`}
                  value={valeurs[c.champ] ?? ''} onChange={(e) => setValeurs((v) => ({ ...v, [c.champ]: e.target.value }))} />
              </div>
            ))}
            <div className="flex items-center gap-3">
              <button type="button" disabled={enCours} onClick={() => void enregistrer()} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer</button>
              {message && <span role="status" className="text-sm text-tk-muted">{message}</span>}
            </div>
          </div>
          {/* Aperçu : le modèle du DAO tel qu'il sera imprimé (champs vides laissés entre crochets) */}
          <div className="rounded-lg border border-tk-border bg-white p-5 text-sm leading-relaxed text-slate-900">
            <p className="mb-3 text-center font-bold">{actuel.titre}</p>
            {actuel.apercu.map((p, i) => <p key={i} className={`mb-1.5 ${/\[[^\]]+\]/.test(p) ? 'rounded bg-orange-100 text-orange-800' : ''}`}>{p}</p>)}
          </div>
        </div>
      )}
    </div>
  );
}
