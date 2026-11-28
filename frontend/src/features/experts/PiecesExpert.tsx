// Partie 9 · Fiche expert : alertes sur les années de diplôme, diplôme en fin de CV, CV et diplôme téléversés
import { AlertTriangle, FileDown, Paperclip, X } from 'lucide-react';
import type { DonneesExpert, Expert } from '@domain/entities';
import { alertesDiplomes } from '@domain/rules/cv.rules';
import { envoyerFichierExpert, retirerFichierExpert, telechargerFichierExpert } from '@frontend/features/experts/experts.api';

interface Props {
  f: DonneesExpert;
  maj: <K extends keyof DonneesExpert>(k: K, v: DonneesExpert[K]) => void;
  /** Expert enregistré (null pour un nouvel expert : les fichiers se joignent après le premier enregistrement). */
  actuel: Expert | null;
  onFichier: (e: Expert) => void;
  onErreur: (m: string) => void;
}

export function PiecesExpert({ f, maj, actuel, onFichier, onErreur }: Props) {
  const alertes = alertesDiplomes(f.dateNaissance, f.diplomes.filter((d) => d.diplome.trim() || d.annee.trim()));
  const piece = (type: 'cv' | 'diplome', libelle: string, accept: string, present?: boolean) => (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-44 text-tk-muted">{libelle}</span>
      {!actuel ? <span className="text-xs text-tk-muted">Enregistrez d’abord l’expert</span> : present ? (
        <>
          <button type="button" onClick={() => void telechargerFichierExpert(actuel, type).catch((e) => onErreur((e as Error).message))} className="inline-flex items-center gap-1 text-tk-accent underline"><FileDown className="h-4 w-4" /> Télécharger</button>
          <button type="button" title="Retirer" onClick={() => void retirerFichierExpert(actuel.id, type).then(onFichier).catch((e) => onErreur((e as Error).message))} className="text-tk-muted hover:text-red-500"><X className="h-4 w-4" /></button>
        </>
      ) : (
        <label className="inline-flex cursor-pointer items-center gap-1 text-tk-accent"><Paperclip className="h-4 w-4" /> Joindre
          <input type="file" accept={accept} className="hidden" onChange={(e) => {
            const fichier = e.target.files?.[0];
            e.target.value = '';
            if (fichier) void envoyerFichierExpert(actuel.id, type, fichier).then(onFichier).catch((err) => onErreur((err as Error).message));
          }} /></label>
      )}
    </div>
  );

  return (
    <section className="space-y-3 rounded-xl border border-tk-border bg-tk-card p-5">
      <p className="font-semibold">Pièces et options du CV</p>
      {alertes.length > 0 && !f.ignorerAlertes && (
        <div role="alert" className="rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 text-sm text-orange-700 dark:text-orange-300">
          <p className="mb-1 flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> Années de diplôme à vérifier</p>
          <ul className="list-disc pl-5">{alertes.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}
      {alertes.length > 0 && (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.ignorerAlertes} onChange={(e) => maj('ignorerAlertes', e.target.checked)} /> Ignorer l’avertissement (années vérifiées)</label>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.inclureDiplome} onChange={(e) => maj('inclureDiplome', e.target.checked)} /> Inclure le diplôme en fin de CV</label>
      {piece('cv', 'CV d’origine (PDF)', '.pdf', actuel?.aUnCv)}
      {piece('diplome', 'Diplôme (PDF, PNG ou JPG)', '.pdf,.png,.jpg,.jpeg', actuel?.aUnDiplome)}
      <p className="text-xs text-tk-muted">Un diplôme en image est reproduit dans la section « Diplôme » du CV ; un diplôme PDF est joint à côté du CV dans l’enveloppe B.</p>
    </section>
  );
}
