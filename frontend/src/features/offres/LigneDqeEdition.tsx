// Partie 7 · Ligne du DQE en mode édition (désignation, unité, quantité, prix unitaire HT)
import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import type { LigneOffreVue, NouvelleLigneData } from '@domain/entities';

const cellule = 'w-full rounded-md border border-tk-border bg-tk-panel px-2 py-1 text-sm text-tk-text outline-none focus:border-tk-accent';
const nombre = (v: string) => Number(v.replace(/[\s  ]/g, '').replace(',', '.'));

interface Props {
  ligne: LigneOffreVue;
  onValider: (d: Partial<NouvelleLigneData>) => Promise<void>;
  onAnnuler: () => void;
}

export function LigneDqeEdition({ ligne, onValider, onAnnuler }: Props) {
  const [v, setV] = useState({ numItem: ligne.numItem, designation: ligne.designation, unite: ligne.unite ?? '', quantite: String(ligne.quantite), prix: String(ligne.prixUnitaireHT) });
  const [enCours, setEnCours] = useState(false);
  const total = (nombre(v.quantite) || 0) * (nombre(v.prix) || 0);
  async function valider() {
    setEnCours(true);
    try {
      await onValider({ numItem: v.numItem, designation: v.designation, unite: v.unite, quantite: nombre(v.quantite), prixUnitaireHT: nombre(v.prix) });
    } finally { setEnCours(false); }
  }
  return (
    <tr className="border-b border-tk-border bg-tk-panel/40" onKeyDown={(e) => { if (e.key === 'Enter') void valider(); if (e.key === 'Escape') onAnnuler(); }}>
      <td className="w-20 p-2"><input aria-label="Numéro" className={cellule} value={v.numItem} onChange={(e) => setV({ ...v, numItem: e.target.value })} /></td>
      <td className="min-w-56 p-2"><input aria-label="Désignation" className={cellule} value={v.designation} onChange={(e) => setV({ ...v, designation: e.target.value })} />
        <input aria-label="Unité" placeholder="Unité" className={`${cellule} mt-1 w-24`} value={v.unite} onChange={(e) => setV({ ...v, unite: e.target.value })} /></td>
      <td className="w-28 p-2"><input aria-label="Quantité" inputMode="decimal" className={`${cellule} text-right`} value={v.quantite} onChange={(e) => setV({ ...v, quantite: e.target.value })} /></td>
      <td className="w-36 p-2"><input aria-label="Prix unitaire HT" inputMode="decimal" className={`${cellule} text-right`} value={v.prix} onChange={(e) => setV({ ...v, prix: e.target.value })} /></td>
      <td className="whitespace-nowrap p-2 text-right font-semibold">{Math.round(total).toLocaleString('fr-FR')}</td>
      <td className="p-2" />
      <td className="whitespace-nowrap p-2 text-right">
        <button type="button" title="Enregistrer" onClick={() => void valider()} disabled={enCours} className="rounded-md p-1.5 text-emerald-600 hover:bg-tk-panel">
          {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}</button>
        <button type="button" title="Annuler" onClick={onAnnuler} className="rounded-md p-1.5 text-tk-muted hover:bg-tk-panel"><X className="h-4 w-4" /></button>
      </td>
    </tr>
  );
}
