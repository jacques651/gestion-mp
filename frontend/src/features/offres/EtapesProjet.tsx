// Projet · Étapes guidées du dossier : projet, références du DAO, offre technique, offre financière, dépôt.
// Chaque étape affiche son état (faite, en cours, à faire) et mène à la partie correspondante de la page.
import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, CircleDot } from 'lucide-react';
import type { MarcheVue } from '@domain/entities';
import type { ChecklistDossier } from '@domain/rules/dossier.rules';
import { LIBELLES_STATUT, STATUTS_PROJET, statutProjet } from '@domain/rules/tableau-bord.rules';
import { getChecklist } from '@frontend/features/dossier/checklist.api';

type Etat = 'FAITE' | 'EN_COURS' | 'A_FAIRE';
interface Etape { titre: string; detail: string; etat: Etat; ancre: string }

/** États des étapes à partir du marché, de ses lignes et de la checklist. */
export function etapesProjet(m: MarcheVue, lignes: { prixUnitaireHT: number }[], c: ChecklistDossier | null): Etape[] {
  const manquent = [!m.numeroDao?.trim() && 'numéro', !m.objetMarche?.trim() && 'objet', !m.autoriteContractante?.trim() && 'autorité', !m.dateLimiteDepot && 'date limite', !(m.montantCautionExige > 0) && 'caution'].filter(Boolean) as string[];
  const pourcent = (financiere: boolean) => {
    const els = (c?.elements ?? []).filter((e) => (e.partie === 'FINANCIERE') === financiere && e.statut !== 'NON_EXIGEE');
    return els.length ? Math.round((els.filter((e) => e.statut === 'OK' || e.statut === 'NEANT' || e.statut === 'DEROGATION').length / els.length) * 100) : 100;
  };
  const tech = pourcent(false);
  const sansPrix = lignes.filter((l) => !(l.prixUnitaireHT > 0)).length;
  const fin = pourcent(true);
  const ami = m.typeProcedure === 'AMI';
  const statut = statutProjet(m.statutSoumission);
  return [
    { titre: 'Projet', ancre: 'etape-projet', etat: m.typeProcedure ? 'FAITE' : 'A_FAIRE', detail: m.typeProcedure ? 'Procédure choisie' : 'Procédure à préciser' },
    { titre: 'Références du DAO', ancre: 'etape-references', etat: manquent.length ? 'EN_COURS' : 'FAITE', detail: manquent.length ? `À compléter : ${manquent.join(', ')}` : 'Complètes' },
    { titre: 'Offre technique', ancre: 'etape-technique', etat: tech === 100 ? 'FAITE' : tech > 0 ? 'EN_COURS' : 'A_FAIRE', detail: `${tech} % des pièces prêtes` },
    ami ? { titre: 'Offre financière', ancre: 'etape-financiere', etat: 'FAITE', detail: 'Sans objet (AMI)' }
      : { titre: 'Offre financière', ancre: 'etape-financiere', etat: !lignes.length ? 'A_FAIRE' : sansPrix || fin < 100 ? 'EN_COURS' : 'FAITE',
        detail: !lignes.length ? 'Aucune ligne de prix' : sansPrix ? `${sansPrix} ligne${sansPrix > 1 ? 's' : ''} sans prix` : `${fin} % des pièces prêtes` },
    { titre: 'Dépôt', ancre: 'etape-depot', etat: statut === 'BROUILLON' ? 'A_FAIRE' : 'FAITE', detail: LIBELLES_STATUT[statut] },
  ];
}

export function EtapesProjet({ marche, lignes, version, cle, onStatut }: { marche: MarcheVue; lignes: { prixUnitaireHT: number }[]; version: unknown; cle?: number; onStatut: (s: string) => void }) {
  const [c, setC] = useState<ChecklistDossier | null>(null);
  useEffect(() => { getChecklist(marche.id).then(setC).catch(() => setC(null)); }, [marche.id, version, cle]);
  const etapes = etapesProjet(marche, lignes, c);
  const aller = (ancre: string) => document.getElementById(ancre)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <nav aria-label="Étapes du projet" className="w-full rounded-xl border border-tk-border bg-tk-card p-4">
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {etapes.map((e, i) => {
          const Icone = e.etat === 'FAITE' ? CheckCircle2 : e.etat === 'EN_COURS' ? CircleDot : Circle;
          return (
            <li key={e.titre}>
              <button type="button" onClick={() => aller(e.ancre)}
                className={`flex h-full w-full items-start gap-2 rounded-lg border p-3 text-left transition hover:border-tk-accent ${e.etat === 'FAITE' ? 'border-emerald-500/40 bg-emerald-500/10' : e.etat === 'EN_COURS' ? 'border-orange-500/40 bg-orange-500/10' : 'border-tk-border'}`}>
                <Icone className={`mt-0.5 h-5 w-5 shrink-0 ${e.etat === 'FAITE' ? 'text-emerald-600 dark:text-emerald-300' : e.etat === 'EN_COURS' ? 'text-orange-600 dark:text-orange-300' : 'text-tk-muted'}`} />
                <span><span className="block text-sm font-semibold">{i + 1}. {e.titre}</span><span className="block text-xs text-tk-muted">{e.detail}</span></span>
              </button>
            </li>
          );
        })}
      </ol>
      <label id="etape-depot" className="mt-3 flex flex-wrap items-center gap-2 text-sm text-tk-muted">Statut du projet
        <select className="rounded-lg border border-tk-border bg-tk-panel px-3 py-1.5 text-tk-text" value={statutProjet(marche.statutSoumission)} onChange={(e) => onStatut(e.target.value)}>
          {STATUTS_PROJET.map((s) => <option key={s} value={s}>{LIBELLES_STATUT[s]}</option>)}
        </select>
        <span className="text-xs">Indiquez « Déposé », puis « Attribué » ou « Non retenu » : le tableau de bord calcule votre taux de réussite.</span>
      </label>
    </nav>
  );
}
