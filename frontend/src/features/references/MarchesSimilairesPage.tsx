// Partie 8 · Marchés similaires exécutés : référence, objet, montant, année, client (joints à l'enveloppe B du dossier)
// Classés par domaine : le domaine est proposé automatiquement d'après l'objet et reste modifiable.
import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import { History, Loader2, PenLine, Plus, Save, Trash2, X } from 'lucide-react';
import { validerMarcheSimilaire, type DonneesMarcheSimilaire, type MarcheSimilaire } from '@domain/entities';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { DOMAINES, DOMAINE_AUTRE, classerDomaine, grouperParDomaine, libelleDomaine } from '@domain/rules/domaines.rules';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { creerSimilaire, listerSimilaires, majSimilaire, supprimerSimilaire } from '@frontend/features/references/references.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-sm text-tk-text outline-none focus:border-tk-accent';
// domaine vide : classement automatique d'après l'objet
const VIDE = { reference: '', objet: '', montant: '', annee: String(new Date().getFullYear() - 1), client: '', domaine: '' };
const nombre = (v: string) => Number(v.replace(/[\s  ]/g, '').replace(',', '.'));

export function MarchesSimilairesPage({ initiaux }: { initiaux?: MarcheSimilaire[] }) {
  const [liste, setListe] = useState<MarcheSimilaire[] | null>(initiaux ?? null);
  const [f, setF] = useState(VIDE);
  const [edition, setEdition] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  const [enCours, setEnCours] = useState(false);
  const charger = useCallback(() => listerSimilaires().then(setListe).catch(setErreurChargement), []);
  useEffect(() => { if (!initiaux) void charger(); }, [charger, initiaux]);

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    const d: DonneesMarcheSimilaire = { reference: f.reference, objet: f.objet, client: f.client, montant: nombre(f.montant), annee: Number(f.annee), ...(f.domaine ? { domaine: f.domaine } : {}) };
    const p = validerMarcheSimilaire(d);
    if (p.length) return setErreur(`À corriger : ${p.join(', ')}.`);
    setEnCours(true); setErreur(null);
    try {
      if (edition === null) await creerSimilaire(d); else await majSimilaire(edition, d);
      setF(VIDE); setEdition(null); await charger();
    } catch (err) { setErreur((err as Error).message); } finally { setEnCours(false); }
  }
  const modifier = (m: MarcheSimilaire) => { setEdition(m.id); setF({ reference: m.reference, objet: m.objet, montant: String(m.montant), annee: String(m.annee), client: m.client, domaine: m.domaine ?? '' }); };
  const domaineAuto = f.objet.trim() ? classerDomaine(f.objet) : null;
  const groupes = grouperParDomaine(liste ?? []);
  const total = (liste ?? []).reduce((s, m) => s + m.montant, 0);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageBanner titre="Marchés similaires" description="Références de l’entreprise, jointes à l’enveloppe B du dossier complet (marches_similaires.csv)" icone={<History className="h-5 w-5" />} />
      {erreurChargement != null && <ErreurChargement erreur={erreurChargement} onReessayer={charger} />}

      <form onSubmit={enregistrer} className="grid gap-3 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-6">
        <input aria-label="Référence" placeholder="Référence du marché" maxLength={150} className={`${champ} md:col-span-2`} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
        <input aria-label="Client" placeholder="Client (autorité contractante)" maxLength={255} className={`${champ} md:col-span-2`} value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} />
        <input aria-label="Montant" placeholder="Montant (F CFA)" inputMode="numeric" className={champ} value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value })} />
        <input aria-label="Année" type="number" min={1980} max={new Date().getFullYear()} className={champ} value={f.annee} onChange={(e) => setF({ ...f, annee: e.target.value })} />
        <textarea aria-label="Objet" placeholder="Objet du marché" rows={2} className={`${champ} md:col-span-5`} value={f.objet} onChange={(e) => setF({ ...f, objet: e.target.value })} />
        {/* Domaine : automatique (déduit de l'objet en direct) ou choisi */}
        <label className="text-sm text-tk-muted md:col-span-6">Domaine
          <select aria-label="Domaine" className={`${champ} mt-1 md:max-w-md`} value={f.domaine} onChange={(e) => setF({ ...f, domaine: e.target.value })}>
            <option value="">Automatique{domaineAuto ? ` : ${libelleDomaine(domaineAuto)}` : ' (d’après l’objet)'}</option>
            {[...DOMAINES, DOMAINE_AUTRE].map((x) => <option key={x.code} value={x.code}>{x.libelle}</option>)}
          </select>
        </label>
        <div className="flex items-start gap-2">
          <button type="submit" disabled={enCours} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : edition === null ? <Plus className="h-4 w-4" /> : <Save className="h-4 w-4" />} {edition === null ? 'Ajouter' : 'Enregistrer'}
          </button>
          {edition !== null && <button type="button" title="Annuler" onClick={() => { setEdition(null); setF(VIDE); }} className="rounded-lg border border-tk-border p-2"><X className="h-4 w-4" /></button>}
        </div>
        {erreur && <p className="text-sm text-red-600 dark:text-red-300 md:col-span-6">{erreur}</p>}
      </form>

      <div className="w-full overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-tk-border text-tk-muted">
            <tr><th className="p-3">Référence</th><th className="p-3">Objet</th><th className="p-3 text-right">Montant</th><th className="p-3">Année</th><th className="p-3">Client</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {liste === null && <tr><td colSpan={6} className="p-4 text-tk-muted">Chargement…</td></tr>}
            {liste?.length === 0 && <tr><td colSpan={6} className="p-4 text-tk-muted">Aucune référence. Ajoutez vos marchés déjà exécutés.</td></tr>}
            {groupes.map((g) => (
              <Fragment key={g.code}>
                {/* En-tête de domaine : nombre de références et montant cumulé */}
                <tr className="bg-tk-panel">
                  <td colSpan={6} className="p-3 font-semibold">
                    {g.libelle} <span className="ml-2 text-xs font-normal text-tk-muted">{g.references.length} référence{g.references.length > 1 ? 's' : ''} · {formaterMontant(g.references.reduce((x, m) => x + m.montant, 0))} F CFA</span>
                  </td>
                </tr>
                {g.references.map((m) => (
                  <tr key={m.id} className="border-b border-tk-border align-top last:border-0">
                    <td className="p-3 font-semibold">{m.reference}</td><td className="p-3">{m.objet}</td>
                    <td className="whitespace-nowrap p-3 text-right">{formaterMontant(m.montant)} F CFA</td><td className="p-3">{m.annee}</td><td className="p-3">{m.client}</td>
                    <td className="whitespace-nowrap p-3 text-right">
                      <button type="button" title="Modifier" onClick={() => modifier(m)} className="rounded-md p-1.5 text-tk-muted hover:text-tk-accent"><PenLine className="h-4 w-4" /></button>
                      <button type="button" title="Supprimer" onClick={() => void supprimerSimilaire(m.id).then(charger).catch((e) => setErreur((e as Error).message))} className="rounded-md p-1.5 text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
          {(liste?.length ?? 0) > 0 && <tfoot className="border-t border-tk-border"><tr><td colSpan={2} className="p-3 font-semibold">Total ({liste!.length})</td><td className="whitespace-nowrap p-3 text-right font-bold">{formaterMontant(total)} F CFA</td><td colSpan={3} /></tr></tfoot>}
        </table>
      </div>
    </div>
  );
}
