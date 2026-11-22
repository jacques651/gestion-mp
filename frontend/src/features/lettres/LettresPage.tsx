// Partie 5 du manuel · Page « Lettres » : lettres de soumission générées par marché, puis lettre libre (sans marché)
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileDown, Loader2, Pencil } from 'lucide-react';
import type { LettreGeneree } from '@domain/entities';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { court, uneLigne } from '@domain/utils/texte';
import { listerLettresGenerees, telechargerLettreSoumission } from '@frontend/features/marches/marches.api';
import { LettreForm } from '@frontend/features/lettres/LettreForm';

export function LettresGenerees({ lettresInitiales }: { lettresInitiales?: LettreGeneree[] }) {
  const [lettres, setLettres] = useState<LettreGeneree[] | null>(lettresInitiales ?? null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<number | null>(null);
  useEffect(() => { if (!lettresInitiales) listerLettresGenerees().then(setLettres).catch((e) => { setErreur(e.message); setLettres([]); }); }, [lettresInitiales]);

  // Retéléchargement avec les mêmes paramètres (montants recalculés à partir des lignes actuelles du marché)
  async function retelecharger(l: LettreGeneree) {
    setEnCours(l.id); setErreur(null);
    try {
      await telechargerLettreSoumission(l.marcheId, l.numeroDao, { validiteJours: l.validiteJours, lieu: l.lieu, estFinancementExterieur: l.financementExterieur,
        signataireNom: l.signataireNom ?? undefined, qualiteSignataire: l.qualiteSignataire ?? undefined });
      setLettres(await listerLettresGenerees());
    } catch (e) { setErreur((e as Error).message); }
    finally { setEnCours(null); }
  }

  return (
    <section className="overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
      <p className="px-4 pt-4 font-semibold">Lettres de soumission générées</p>
      <p className="px-4 pb-3 text-sm text-tk-muted">Ouvrez un marché puis « Modifier la lettre » pour en créer une. Le retéléchargement recalcule les montants à partir des lignes actuelles.</p>
      <table className="w-full min-w-[44rem] text-left text-sm">
        <thead className="border-y border-tk-border text-tk-muted">
          <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Marché</th><th className="px-3 py-2">Signataire</th><th className="px-3 py-2">Validité</th><th className="px-3 py-2 text-right">Montant TTC</th><th className="px-3 py-2" /></tr>
        </thead>
        <tbody>
          {lettres === null && <tr><td colSpan={6} className="p-4 text-tk-muted"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" /> Chargement…</td></tr>}
          {lettres?.length === 0 && <tr><td colSpan={6} className="p-4 text-tk-muted">Aucune lettre générée pour l’instant.</td></tr>}
          {lettres?.map((l) => (
            <tr key={l.id} className="border-b border-tk-border last:border-0">
              <td className="whitespace-nowrap px-3 py-2">{new Date(l.creeLe).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</td>
              <td className="px-3 py-2"><p className="font-semibold">{uneLigne(l.numeroDao)}</p><p className="text-xs text-tk-muted" title={uneLigne(l.objetMarche)}>{court(uneLigne(l.objetMarche), 60)}</p></td>
              <td className="px-3 py-2">{l.signataireNom ?? <span className="text-tk-muted">Compte connecté</span>}{l.qualiteSignataire ? <span className="block text-xs text-tk-muted">{l.qualiteSignataire}</span> : null}</td>
              <td className="px-3 py-2">{l.validiteJours} j · {l.lieu}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formaterMontant(l.totalTTC)} F CFA</td>
              <td className="whitespace-nowrap px-3 py-2 text-right">
                <Link to={`/marches/${l.marcheId}/lettre`} title="Modifier la lettre" className="mr-1 inline-flex rounded-md p-1.5 text-tk-muted hover:bg-tk-panel hover:text-tk-accent"><Pencil className="h-4 w-4" /></Link>
                <button type="button" title="Retélécharger" onClick={() => retelecharger(l)} disabled={enCours === l.id} className="inline-flex rounded-md p-1.5 text-tk-muted hover:bg-tk-panel hover:text-tk-accent">
                  {enCours === l.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {erreur && <p className="p-4 text-sm text-red-600 dark:text-red-300">{erreur}</p>}
    </section>
  );
}

export function LettresPage() {
  return (
    <div className="max-w-5xl space-y-6">
      <LettreForm />
      <LettresGenerees />
    </div>
  );
}
