// Étape 4 · Détail marché : dossier final en un seul PDF par offre, exemplaire ORIGINAL ou COPIE
import { useEffect, useState } from 'react';
import { BookCopy, Loader2 } from 'lucide-react';
import { lireJson } from '@frontend/lib/http';

type Offre = 'TECHNIQUE' | 'FINANCIERE';
type Exemplaire = 'ORIGINAL' | 'COPIE';

export function DossierFinal({ marcheId, lieu, onErreur, sansOffreFinanciere = false }: { marcheId: number; lieu?: string; onErreur: (m: string) => void; sansOffreFinanciere?: boolean }) {
  const [enCours, setEnCours] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Mode « emplacements » : pages « INSÉRER ICI » à la place des documents externes (insertion manuelle des originaux)
  const [emplacements, setEmplacements] = useState(false);
  // Profil du DAO : nombre de copies demandé (IC 15.7)
  const [copies, setCopies] = useState<number | null>(null);
  useEffect(() => { fetch(`/api/marches/${marcheId}/conformite-dao`).then((r) => (r.ok ? r.json() : null)).then((e) => setCopies(e?.profil?.copies?.valeur ?? null)).catch(() => undefined); }, [marcheId]);

  async function telecharger(offre: Offre, exemplaire: Exemplaire) {
    setEnCours(`${offre}-${exemplaire}`);
    setInfo(null);
    try {
      const p = new URLSearchParams({ offre, exemplaire, ...(lieu ? { lieu } : {}), ...(emplacements ? { emplacements: '1' } : {}) });
      const rep = await fetch(`/api/marches/${marcheId}/dossier-final.pdf?${p}`);
      if (!rep.ok) await lireJson<never>(rep);
      const manques = Number(rep.headers.get('X-Pieces-Manquantes') ?? 0);
      const nom = rep.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] ?? `dossier-${offre.toLowerCase()}.pdf`;
      const url = URL.createObjectURL(await rep.blob());
      const a = document.createElement('a');
      a.href = url; a.download = nom; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      if (manques) setInfo(`${manques} page(s) « PIÈCE À JOINDRE » insérée(s) : complétez la checklist puis régénérez.`);
    } catch (e) { onErreur((e as Error).message); } finally { setEnCours(null); }
  }

  const bouton = (offre: Offre, exemplaire: Exemplaire) => (
    <button key={`${offre}-${exemplaire}`} type="button" disabled={!!enCours} onClick={() => void telecharger(offre, exemplaire)}
      className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-panel hover:text-tk-accent disabled:opacity-60">
      {enCours === `${offre}-${exemplaire}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookCopy className="h-4 w-4" />}
      {offre === 'TECHNIQUE' ? 'Offre technique' : 'Offre financière'} · {exemplaire}
    </button>
  );

  return (
    <section aria-label="Dossier final" className="space-y-3 rounded-xl border border-tk-border bg-tk-card p-5">
      <h2 className="font-semibold">Dossier final (PDF à imprimer)</h2>
      <p className="text-xs text-tk-muted">Page de garde, sommaire, intercalaires, formulaires, CV, pièces jointes et offre financière, dans l’ordre du dossier papier. Une pièce manquante est remplacée par une page « PIÈCE À JOINDRE ».</p>
      <div role="radiogroup" aria-label="Documents externes" className="flex flex-wrap gap-2 text-sm">
        {([[false, 'Avec les pièces jointes'], [true, 'Avec les emplacements à insérer']] as const).map(([v, t]) => (
          <button key={t} type="button" role="radio" aria-checked={emplacements === v} onClick={() => setEmplacements(v)}
            className={`rounded-lg border-2 px-3 py-1 ${emplacements === v ? 'border-tk-accent bg-tk-accent/10 text-tk-accent' : 'border-tk-border'}`}>{t}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">{/* Projet · une AMI n'a pas d'offre financière */}{(sansOffreFinanciere ? (['TECHNIQUE'] as const) : (['TECHNIQUE', 'FINANCIERE'] as const)).flatMap((o) => (['ORIGINAL', 'COPIE'] as const).map((e) => bouton(o, e)))}</div>
      {copies !== null && <p className="text-sm">Le DAO demande <b>l’original et {copies} copie{copies > 1 ? 's' : ''}</b> : imprimez l’exemplaire COPIE {copies} fois.</p>}
      {info && <p role="status" className="text-sm text-orange-700 dark:text-orange-300">{info}</p>}
    </section>
  );
}
