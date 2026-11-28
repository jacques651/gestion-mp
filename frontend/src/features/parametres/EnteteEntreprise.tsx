// Partie 4 · En-tête personnalisé : texte affiché sous le logo (lettre de soumission, page de garde, CV)
import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { getEntreprise, majEntreprise } from '@frontend/features/parametres/entreprise.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';

export function EnteteEntreprise() {
  const [texte, setTexte] = useState('');
  const [etat, setEtat] = useState<'attente' | 'encours' | 'fait'>('attente');
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { getEntreprise().then((e) => setTexte(e.enteteTexte ?? '')).catch(() => undefined); }, []);

  async function enregistrer() {
    setErreur(null);
    setEtat('encours');
    try { await majEntreprise({ enteteTexte: texte }); setEtat('fait'); } catch (e) { setErreur((e as Error).message); setEtat('attente'); }
  }

  return (
    <section className="space-y-3 rounded-xl border border-tk-border bg-tk-card p-5">
      <h2 className="font-semibold">En-tête des documents</h2>
      <p className="text-sm text-tk-muted">Le logo et ce texte apparaissent en haut de la lettre de soumission, de la page de garde et des CV
        (exemple : « Bâtiment · Travaux publics · Agrément B2 · BP 123 Ouagadougou »).</p>
      <textarea rows={3} maxLength={400} className={champ} value={texte} onChange={(e) => { setTexte(e.target.value); setEtat('attente'); }} />
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void enregistrer()} disabled={etat === 'encours'}
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {etat === 'encours' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer l’en-tête
        </button>
        {etat === 'fait' && <span className="flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Enregistré</span>}
        <span className="ml-auto text-xs text-tk-muted">{texte.length}/400</span>
      </div>
      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
    </section>
  );
}
