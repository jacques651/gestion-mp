// Partie 10 · Détail marché : tableau du matériel exigé par le DAO, rempli avec le parc de l'entreprise
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Plus, Save, Trash2, Truck } from 'lucide-react';
import type { LigneMaterielPropose, MaterielExige } from '@domain/entities';
import { enregistrerMaterielExige, tableauMateriel } from '@frontend/features/references/references.api';

const cellule = 'w-full rounded-md border border-tk-border bg-tk-panel px-2 py-1 text-sm text-tk-text outline-none focus:border-tk-accent';

export function TableauMaterielMarche({ marcheId }: { marcheId: number }) {
  const [lignes, setLignes] = useState<LigneMaterielPropose[]>([]);
  const [exige, setExige] = useState<MaterielExige[]>([]);
  const [edition, setEdition] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const charger = useCallback(() => tableauMateriel(marcheId).then((r) => { setLignes(r.lignes); setExige(r.exige); }).catch((e) => setErreur((e as Error).message)), [marcheId]);
  useEffect(() => { void charger(); }, [charger]);

  async function enregistrer() {
    try { const r = await enregistrerMaterielExige(marcheId, exige); setLignes(r.lignes); setExige(r.exige); setEdition(false); } catch (e) { setErreur((e as Error).message); }
  }
  const manques = lignes.filter((l) => l.manque).length;

  return (
    <section className="space-y-3 rounded-xl border border-tk-border bg-tk-card p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><Truck className="h-4 w-4" /> Matériel exigé par le DAO</h2>
        {lignes.length > 0 && (manques
          ? <span className="inline-flex items-center gap-1 text-sm text-orange-700 dark:text-orange-300"><AlertTriangle className="h-4 w-4" /> {manques} ligne{manques > 1 ? 's' : ''} à compléter</span>
          : <span className="inline-flex items-center gap-1 text-sm text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Tout le matériel est couvert</span>)}
        <Link to="/materiel" className="ml-auto text-sm text-tk-accent underline">Gérer le parc</Link>
        <button type="button" onClick={() => setEdition((x) => !x)} className="text-sm text-tk-accent underline">{edition ? 'Fermer' : 'Modifier la liste exigée'}</button>
      </div>
      {edition && (
        <div className="space-y-2">
          {exige.map((e, i) => (
            <div key={i} className="flex gap-2">
              <input aria-label="Matériel exigé" className={cellule} value={e.designation} onChange={(x) => setExige(exige.map((y, j) => (j === i ? { ...y, designation: x.target.value } : y)))} />
              <input aria-label="Nombre minimum" type="number" min={1} className={`${cellule} w-24`} value={e.quantite} onChange={(x) => setExige(exige.map((y, j) => (j === i ? { ...y, quantite: Number(x.target.value) } : y)))} />
              <button type="button" title="Retirer" onClick={() => setExige(exige.filter((_, j) => j !== i))} className="p-1.5 text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          <div className="flex gap-3">
            <button type="button" onClick={() => setExige([...exige, { designation: '', quantite: 1 }])} className="inline-flex items-center gap-1 text-sm text-tk-accent"><Plus className="h-4 w-4" /> Ajouter</button>
            <button type="button" onClick={() => void enregistrer()} className="inline-flex items-center gap-1 rounded-lg bg-tk-accent px-3 py-1.5 text-sm font-semibold text-white"><Save className="h-4 w-4" /> Enregistrer</button>
          </div>
        </div>
      )}
      {lignes.length === 0 && !edition && <p className="text-sm text-tk-muted">Aucun matériel exigé enregistré pour ce marché (le tableau est repris automatiquement à l’import d’un DAO).</p>}
      {lignes.length > 0 && (
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-tk-border text-tk-muted">
              <tr><th className="p-2">N°</th><th className="p-2">Exigé (minimum)</th><th className="p-2">Description (type, capacité)</th><th className="p-2">Quantité</th><th className="p-2">Âge et état</th><th className="p-2">Appartenance</th><th className="p-2">Justificatifs</th></tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.numero} className={`border-b border-tk-border last:border-0 ${l.manque ? 'bg-orange-500/5' : ''}`}>
                  <td className="p-2">{l.numero}</td><td className="p-2">{l.exige} <span className="text-tk-muted">({l.quantiteExigee})</span></td>
                  <td className="p-2">{l.description}</td><td className="p-2">{l.quantite || ''}</td><td className="p-2">{l.ageEtat}</td><td className="p-2">{l.appartenance}</td>
                  <td className="p-2 text-xs">{l.materiel ? `${l.materiel.justificatifs.length} pièce${l.materiel.justificatifs.length > 1 ? 's' : ''}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
    </section>
  );
}
