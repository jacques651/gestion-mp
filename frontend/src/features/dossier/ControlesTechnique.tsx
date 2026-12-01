// Lot 6 · Offre technique : liste des fournitures avec leur fiche technique, et postes exigés par le DAO avec l'expert affecté.
// Chaque manque est signalé ici et dans la checklist (« Fiche technique manquante pour… », « Poste non pourvu… »).
import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardList, FileDown, ListPlus, Paperclip, Plus, Trash2, UserCheck } from 'lucide-react';
import type { Expert, FicheTechnique, PosteExige } from '@domain/entities';
import { listerExperts } from '@frontend/features/experts/experts.api';
import {
  affecterExpert, ajouterFournitures, ajouterPoste, joindreFiche, listerFiches, listerPostes, reprendreDevis, supprimerFourniture, supprimerPoste, voirFiche,
} from '@frontend/features/dossier/controles-technique.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-sm text-tk-text outline-none focus:border-tk-accent';
const carte = 'w-full rounded-xl border border-tk-border bg-tk-card p-5';

function Etat({ manque, texteOk, texteManque }: { manque: number; texteOk: string; texteManque: string }) {
  return manque
    ? <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-2.5 py-0.5 text-xs font-semibold text-orange-700 dark:text-orange-300"><AlertTriangle className="h-3.5 w-3.5" /> {texteManque}</span>
    : <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> {texteOk}</span>;
}

/** Fiches techniques : la liste des fournitures d'abord, puis une fiche pour chacune. */
export function FichesTechniques({ marcheId, onMaj, onErreur }: { marcheId: number; onMaj: () => void; onErreur: (m: string) => void }) {
  const [fiches, setFiches] = useState<FicheTechnique[] | null>(null);
  const [nouvelle, setNouvelle] = useState('');
  useEffect(() => { listerFiches(marcheId).then(setFiches).catch(() => setFiches([])); }, [marcheId]);
  const agir = (p: Promise<FicheTechnique[]>) => void p.then((f) => { setFiches(f); onMaj(); }).catch((e) => onErreur((e as Error).message));
  const ajouter = (e: FormEvent) => { e.preventDefault(); if (nouvelle.trim()) { agir(ajouterFournitures(marcheId, [nouvelle.trim()])); setNouvelle(''); } };
  const sans = (fiches ?? []).filter((f) => !f.aUneFiche);
  return (
    <div className={carte}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold"><ClipboardList className="h-5 w-5 text-tk-accent" /> Fiches techniques des fournitures</h3>
        {fiches && fiches.length > 0 && <Etat manque={sans.length} texteOk="Toutes les fiches sont jointes" texteManque={`${sans.length} fiche${sans.length > 1 ? 's' : ''} manquante${sans.length > 1 ? 's' : ''}`} />}
      </div>
      <p className="mb-3 text-sm text-tk-muted">1. Listez les fournitures du marché. 2. Joignez la fiche technique de chacune (documentation du fabricant).</p>
      <div className="mb-3 flex flex-wrap gap-2">
        <form onSubmit={ajouter} className="flex min-w-72 flex-1 gap-2">
          <input aria-label="Nouvelle fourniture" className={champ} placeholder="Ex. : Climatiseur split 12 000 BTU" maxLength={255} value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-tk-accent px-3 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> Ajouter</button>
        </form>
        <button type="button" onClick={() => agir(reprendreDevis(marcheId))} title="Une fourniture par ligne du devis"
          className="inline-flex items-center gap-1.5 rounded-lg border border-tk-accent px-3 py-2 text-sm font-semibold text-tk-accent"><ListPlus className="h-4 w-4" /> Reprendre les lignes du devis</button>
      </div>
      {fiches?.length === 0 && <p className="text-sm text-tk-muted">Aucune fourniture listée.</p>}
      <ul className="divide-y divide-tk-border">
        {fiches?.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            {f.aUneFiche ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-orange-500" />}
            <span className="min-w-48 flex-1">{f.designation}{!f.aUneFiche && <span className="block text-xs text-orange-700 dark:text-orange-300">Fiche technique manquante</span>}
              {f.nomOrigine && <span className="block text-xs text-tk-muted">Fichier : {f.nomOrigine}</span>}</span>
            <label className="inline-flex cursor-pointer items-center gap-1 text-xs text-tk-accent"><Paperclip className="h-3.5 w-3.5" /> {f.aUneFiche ? 'Remplacer' : 'Joindre la fiche'}
              <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(x) => { const fi = x.target.files?.[0]; x.target.value = ''; if (fi) agir(joindreFiche(marcheId, f.id, fi)); }} /></label>
            {f.aUneFiche && <button type="button" onClick={() => void voirFiche(marcheId, f).catch((e) => onErreur((e as Error).message))} className="inline-flex items-center gap-1 text-xs text-tk-accent"><FileDown className="h-3.5 w-3.5" /> Voir</button>}
            <button type="button" title="Retirer la fourniture" onClick={() => agir(supprimerFourniture(marcheId, f.id))} className="text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Personnel exigé par le DAO : un poste, un expert affecté (avec CV et diplôme). */
export function PersonnelExige({ marcheId, onMaj, onErreur }: { marcheId: number; onMaj: () => void; onErreur: (m: string) => void }) {
  const [postes, setPostes] = useState<PosteExige[] | null>(null);
  const [experts, setExperts] = useState<Expert[]>([]);
  const [poste, setPoste] = useState('');
  const [qualif, setQualif] = useState('');
  useEffect(() => {
    listerPostes(marcheId).then(setPostes).catch(() => setPostes([]));
    listerExperts().then(setExperts).catch(() => setExperts([]));
  }, [marcheId]);
  const agir = (p: Promise<PosteExige[]>) => void p.then((x) => { setPostes(x); onMaj(); }).catch((e) => onErreur((e as Error).message));
  const ajouter = (e: FormEvent) => { e.preventDefault(); if (poste.trim()) { agir(ajouterPoste(marcheId, poste.trim(), qualif.trim())); setPoste(''); setQualif(''); } };
  const nonPourvus = (postes ?? []).filter((x) => !x.expertId).length;
  return (
    <div className={carte}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold"><UserCheck className="h-5 w-5 text-tk-accent" /> Personnel exigé par le DAO</h3>
        {postes && postes.length > 0 && <Etat manque={nonPourvus} texteOk="Tous les postes sont pourvus" texteManque={`${nonPourvus} poste${nonPourvus > 1 ? 's' : ''} non pourvu${nonPourvus > 1 ? 's' : ''}`} />}
      </div>
      <p className="mb-3 text-sm text-tk-muted">Saisissez les postes demandés par le DAO, puis affectez à chacun un expert de « Experts (CV) ». Sans poste saisi, tous vos experts sont proposés.</p>
      <form onSubmit={ajouter} className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-[1fr_1fr_auto]">
        <input aria-label="Poste" className={champ} placeholder="Poste (ex. : Chef de chantier)" maxLength={150} value={poste} onChange={(e) => setPoste(e.target.value)} />
        <input aria-label="Qualification exigée" className={champ} placeholder="Qualification exigée (ex. : BTS génie civil, 5 ans)" maxLength={255} value={qualif} onChange={(e) => setQualif(e.target.value)} />
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-tk-accent px-3 py-2 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> Ajouter le poste</button>
      </form>
      <ul className="divide-y divide-tk-border">
        {postes?.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            {x.expertId ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-orange-500" />}
            <span className="min-w-48 flex-1"><span className="font-semibold">{x.poste}</span>{x.qualification && <span className="block text-xs text-tk-muted">{x.qualification}</span>}
              {!x.expertId && <span className="block text-xs text-orange-700 dark:text-orange-300">Poste non pourvu</span>}
              {x.expertId && !x.expertADiplome && <span className="block text-xs text-orange-700 dark:text-orange-300">Diplôme de {x.expertNom} à joindre (Experts)</span>}</span>
            <select aria-label={`Expert affecté au poste ${x.poste}`} className="rounded-lg border border-tk-border bg-tk-panel px-2 py-1.5" value={x.expertId ?? ''}
              onChange={(e) => agir(affecterExpert(marcheId, x.id, e.target.value ? Number(e.target.value) : null))}>
              <option value="">Choisir l’expert…</option>
              {experts.map((ex) => <option key={ex.id} value={ex.id}>{ex.nomComplet} · {ex.postePropose}</option>)}
            </select>
            <button type="button" title="Retirer le poste" onClick={() => agir(supprimerPoste(marcheId, x.id))} className="text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}
