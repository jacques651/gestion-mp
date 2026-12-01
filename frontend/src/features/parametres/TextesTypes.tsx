// Dossier modèle · textes types de l'entreprise (méthode de réalisation, organisation des travaux, méthodologie ESSS) :
// repris dans chaque dossier ; « # » en début de ligne : titre en gras, « - » : puce ; {OBJET} et {CHAPITRES} remplis par marché.
import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw, Save } from 'lucide-react';
import { CODES_TEXTES, TEXTES_DEFAUT, TITRES_TEXTES, type CodeTexte } from '@domain/utils/textes-types';
import { lireJson } from '@frontend/lib/http';

const json = (method: string, d: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });

export function TextesTypes() {
  const [textes, setTextes] = useState<Record<CodeTexte, string> | null>(null);
  const [code, setCode] = useState<CodeTexte>('METHODE');
  const [etat, setEtat] = useState<'attente' | 'encours' | 'fait'>('attente');
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { fetch('/api/entreprise/textes-types').then((r) => lireJson<Record<CodeTexte, string>>(r)).then(setTextes).catch((e) => setErreur((e as Error).message)); }, []);
  if (!textes) return erreur ? <p className="text-sm text-red-600">{erreur}</p> : null;
  async function enregistrer() {
    setEtat('encours'); setErreur(null);
    try { setTextes(await lireJson<Record<CodeTexte, string>>(await fetch('/api/entreprise/textes-types', json('PUT', { [code]: textes![code] })))); setEtat('fait'); }
    catch (e) { setErreur((e as Error).message); setEtat('attente'); }
  }
  return (
    <div className="space-y-3 rounded-xl border border-tk-border p-4">
      <p className="font-semibold">Textes types des dossiers</p>
      <p className="text-sm text-tk-muted">Repris dans l’offre technique de chaque dossier. « # » en début de ligne : titre en gras ; « - » : puce ; {'{OBJET}'} : objet du marché ; {'{CHAPITRES}'} : chapitres du devis.</p>
      <div role="tablist" className="flex flex-wrap gap-2">
        {CODES_TEXTES.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={code === c} onClick={() => { setCode(c); setEtat('attente'); }}
            className={`rounded-lg border-2 px-3 py-1.5 text-sm ${code === c ? 'border-tk-accent bg-tk-accent/10 font-semibold text-tk-accent' : 'border-tk-border'}`}>{TITRES_TEXTES[c]}</button>
        ))}
      </div>
      <textarea aria-label={TITRES_TEXTES[code]} rows={16} className="w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 font-mono text-xs text-tk-text outline-none focus:border-tk-accent"
        value={textes[code]} onChange={(e) => { setTextes({ ...textes, [code]: e.target.value }); setEtat('attente'); }} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={etat === 'encours'} onClick={() => void enregistrer()} className="inline-flex items-center gap-2 rounded-lg border border-tk-accent px-4 py-2 text-sm font-semibold text-tk-accent disabled:opacity-60">
          {etat === 'encours' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer ce texte</button>
        <button type="button" onClick={() => { setTextes({ ...textes, [code]: TEXTES_DEFAUT[code] }); setEtat('attente'); }} className="inline-flex items-center gap-1 text-sm text-tk-muted hover:text-tk-accent"><RotateCcw className="h-4 w-4" /> Texte par défaut</button>
        {etat === 'fait' && <span className="flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Enregistré</span>}
      </div>
      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
    </div>
  );
}
