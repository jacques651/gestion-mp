// Partie 6 · Experts (CV) : liste des experts de l'entreprise, fiche détaillée, téléchargement du CV en PDF
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FileDown, GraduationCap, Loader2, Plus, Save, Trash2, UserRound } from 'lucide-react';
import { validerExpert, type DiplomeExpert, type DonneesExpert, type Expert, type ExperienceExpert } from '@domain/entities';
import { PiecesExpert } from '@frontend/features/experts/PiecesExpert';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Aide, Explication } from '@frontend/components/Aide';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { creerExpert, listerExperts, majExpert, supprimerExpert, telechargerCv } from '@frontend/features/experts/experts.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const cellule = 'w-full rounded-md border border-tk-border bg-tk-panel px-2 py-1.5 text-sm text-tk-text outline-none focus:border-tk-accent';

export const EXPERT_VIDE: DonneesExpert = {
  nomComplet: '', postePropose: '', dateNaissance: null, nationalite: 'Burkinabè', telephone: null, email: null, anneesExperience: 0,
  langues: 'Français', diplomes: [{ annee: '', diplome: '', etablissement: '' }], experiences: [{ periode: '', employeur: '', poste: '', missions: '' }], referencesTexte: '',
};
const versDonnees = (e: Expert): DonneesExpert => {
  const { id: _id, entrepriseId: _e, aUnCv: _c, aUnDiplome: _d, alertes: _a, ...d } = e; // eslint-disable-line @typescript-eslint/no-unused-vars
  return d;
};

export function ExpertsPage({ expertsInitiaux }: { expertsInitiaux?: Expert[] }) {
  const [liste, setListe] = useState<Expert[] | null>(expertsInitiaux ?? null);
  const [selection, setSelection] = useState<number | null>(null); // null : nouvel expert
  const [f, setF] = useState<DonneesExpert>(EXPERT_VIDE);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  const charger = useCallback(() => listerExperts().then(setListe).catch(setErreurChargement), []);
  useEffect(() => { if (!expertsInitiaux) void charger(); }, [charger, expertsInitiaux]);

  function choisir(e: Expert | null) {
    setSelection(e?.id ?? null);
    setF(e ? versDonnees(e) : EXPERT_VIDE);
    setMessage(null);
  }
  const maj = <K extends keyof DonneesExpert>(k: K, v: DonneesExpert[K]) => setF((x) => ({ ...x, [k]: v }));
  const majDiplome = (i: number, k: keyof DiplomeExpert, v: string) => maj('diplomes', f.diplomes.map((d, j) => (j === i ? { ...d, [k]: v } : d)));
  const majExperience = (i: number, k: keyof ExperienceExpert, v: string) => maj('experiences', f.experiences.map((d, j) => (j === i ? { ...d, [k]: v } : d)));

  async function enregistrer(ev: FormEvent) {
    ev.preventDefault();
    const probl = validerExpert(f);
    if (probl.length) return setMessage({ ok: false, texte: `À corriger : ${probl.join(', ')}.` });
    setEnCours(true); setMessage(null);
    try {
      const e = selection === null ? await creerExpert(f) : await majExpert(selection, f);
      await charger();
      setSelection(e.id);
      setF(versDonnees(e));
      setMessage({ ok: true, texte: 'Expert enregistré. Son CV sera joint à l’enveloppe B du dossier complet.' });
    } catch (e) { setMessage({ ok: false, texte: (e as Error).message }); }
    finally { setEnCours(false); }
  }
  async function supprimer(e: Expert) {
    if (!window.confirm(`Supprimer l’expert ${e.nomComplet} ?`)) return;
    try { await supprimerExpert(e.id); if (selection === e.id) choisir(null); await charger(); } catch (err) { setMessage({ ok: false, texte: (err as Error).message }); }
  }

  const actuel = liste?.find((e) => e.id === selection) ?? null;

  return (
    <div className="max-w-6xl space-y-6">
      <PageBanner titre="Experts (CV)" description="Personnel clé proposé : un CV au format standard, généré en PDF"
        icone={<GraduationCap className="h-5 w-5" />} />
      <Explication>
        Saisissez une fois chaque expert (identité, diplômes, expériences, références). Le CV est généré en PDF au format
        « personnel clé » des DAO, et chaque CV est joint automatiquement à l’enveloppe B du dossier complet (ZIP).
      </Explication>
      {erreurChargement != null && <ErreurChargement erreur={erreurChargement} />}

      <div className="grid items-start gap-6 lg:grid-cols-[18rem_1fr]">
        {/* Liste des experts */}
        <aside className="rounded-xl border border-tk-border bg-tk-card">
          <button type="button" onClick={() => choisir(null)} className="flex w-full items-center gap-2 border-b border-tk-border px-4 py-3 text-sm font-semibold text-tk-accent hover:bg-tk-panel">
            <Plus className="h-4 w-4" /> Nouvel expert
          </button>
          {liste === null && <p className="p-4 text-sm text-tk-muted"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" /> Chargement…</p>}
          {liste?.length === 0 && <p className="p-4 text-sm text-tk-muted">Aucun expert pour l’instant.</p>}
          <ul>
            {liste?.map((e) => (
              <li key={e.id} className={`flex items-center gap-2 border-b border-tk-border px-3 py-2 last:border-0 ${selection === e.id ? 'bg-[color-mix(in_srgb,var(--tk-accent)_12%,transparent)]' : ''}`}>
                <button type="button" onClick={() => choisir(e)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <UserRound className="h-4 w-4 shrink-0 text-tk-muted" />
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{e.nomComplet}</span><span className="block truncate text-xs text-tk-muted">{e.postePropose}</span></span>
                </button>
                <button type="button" title="Télécharger le CV" onClick={() => telechargerCv(e).catch((err) => setMessage({ ok: false, texte: (err as Error).message }))} className="rounded-md p-1.5 text-tk-muted hover:bg-tk-panel hover:text-tk-accent"><FileDown className="h-4 w-4" /></button>
                <button type="button" title="Supprimer" onClick={() => supprimer(e)} className="rounded-md p-1.5 text-tk-muted hover:bg-tk-panel hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </aside>

        {/* Fiche de l'expert */}
        <form onSubmit={enregistrer} className="space-y-5">
          <section className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-2">
            <p className="font-semibold md:col-span-2">{selection === null ? 'Nouvel expert' : `Fiche de ${actuel?.nomComplet ?? ''}`}</p>
            <label className="text-sm text-tk-muted">Nom et prénoms<input required maxLength={150} className={`${champ} mt-1`} value={f.nomComplet} onChange={(e) => maj('nomComplet', e.target.value)} /></label>
            <label className="text-sm text-tk-muted">Poste proposé<Aide texte="Poste tel qu'il figure dans les DPAO, par exemple Chef de mission ou Ingénieur des travaux." />
              <input required maxLength={150} className={`${champ} mt-1`} value={f.postePropose} onChange={(e) => maj('postePropose', e.target.value)} placeholder="Chef de mission" /></label>
            <label className="text-sm text-tk-muted">Date de naissance<input type="date" className={`${champ} mt-1`} value={f.dateNaissance ?? ''} onChange={(e) => maj('dateNaissance', e.target.value || null)} /></label>
            <label className="text-sm text-tk-muted">Nationalité<input maxLength={60} className={`${champ} mt-1`} value={f.nationalite ?? ''} onChange={(e) => maj('nationalite', e.target.value)} /></label>
            <label className="text-sm text-tk-muted">Téléphone<input maxLength={50} className={`${champ} mt-1`} value={f.telephone ?? ''} onChange={(e) => maj('telephone', e.target.value)} /></label>
            <label className="text-sm text-tk-muted">Email<input type="email" maxLength={100} className={`${champ} mt-1`} value={f.email ?? ''} onChange={(e) => maj('email', e.target.value)} /></label>
            <label className="text-sm text-tk-muted">Années d’expérience<input type="number" min={0} max={60} className={`${champ} mt-1`} value={f.anneesExperience} onChange={(e) => maj('anneesExperience', Math.max(0, Math.round(Number(e.target.value) || 0)))} /></label>
            <label className="text-sm text-tk-muted">Langues<input maxLength={200} className={`${champ} mt-1`} value={f.langues ?? ''} onChange={(e) => maj('langues', e.target.value)} placeholder="Français (courant), Mooré (courant)" /></label>
          </section>

          <section className="rounded-xl border border-tk-border bg-tk-card p-5">
            <div className="mb-2 flex items-center justify-between"><p className="font-semibold">Formation et diplômes</p>
              <button type="button" onClick={() => maj('diplomes', [...f.diplomes, { annee: '', diplome: '', etablissement: '' }])} className="inline-flex items-center gap-1 text-sm font-semibold text-tk-accent"><Plus className="h-4 w-4" /> Ajouter</button></div>
            {f.diplomes.map((d, i) => (
              <div key={i} className="mb-2 grid gap-2 sm:grid-cols-[6rem_1fr_1fr_auto]">
                <input aria-label="Année" className={cellule} placeholder="Année" value={d.annee} onChange={(e) => majDiplome(i, 'annee', e.target.value)} />
                <input aria-label="Diplôme" className={cellule} placeholder="Diplôme (ex : Ingénieur génie civil)" value={d.diplome} onChange={(e) => majDiplome(i, 'diplome', e.target.value)} />
                <input aria-label="Établissement" className={cellule} placeholder="Établissement" value={d.etablissement} onChange={(e) => majDiplome(i, 'etablissement', e.target.value)} />
                <button type="button" title="Retirer" onClick={() => maj('diplomes', f.diplomes.filter((_, j) => j !== i))} className="rounded-md p-1.5 text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-tk-border bg-tk-card p-5">
            <div className="mb-2 flex items-center justify-between"><p className="font-semibold">Expérience professionnelle</p>
              <button type="button" onClick={() => maj('experiences', [...f.experiences, { periode: '', employeur: '', poste: '', missions: '' }])} className="inline-flex items-center gap-1 text-sm font-semibold text-tk-accent"><Plus className="h-4 w-4" /> Ajouter</button></div>
            {f.experiences.map((x, i) => (
              <div key={i} className="mb-3 grid gap-2 rounded-lg border border-tk-border p-2 sm:grid-cols-3">
                <input aria-label="Période" className={cellule} placeholder="Période (ex : 2021 à 2024)" value={x.periode} onChange={(e) => majExperience(i, 'periode', e.target.value)} />
                <input aria-label="Employeur" className={cellule} placeholder="Employeur" value={x.employeur} onChange={(e) => majExperience(i, 'employeur', e.target.value)} />
                <input aria-label="Poste occupé" className={cellule} placeholder="Poste occupé" value={x.poste} onChange={(e) => majExperience(i, 'poste', e.target.value)} />
                <textarea aria-label="Missions et réalisations" rows={2} className={`${cellule} sm:col-span-3`} placeholder="Missions et réalisations" value={x.missions} onChange={(e) => majExperience(i, 'missions', e.target.value)} />
                {/* Étape 3 · Maître d'ouvrage (colonne du CV au modèle du DAO) */}
                <input aria-label="Maître d’ouvrage" className={`${cellule} sm:col-span-3`} placeholder="Maître d’ouvrage (ex. Commune de Oula)" value={x.maitreOuvrage ?? ''} onChange={(e) => majExperience(i, 'maitreOuvrage', e.target.value)} />
                <button type="button" onClick={() => maj('experiences', f.experiences.filter((_, j) => j !== i))} className="justify-self-end text-xs text-tk-muted hover:text-red-500 sm:col-span-3">Retirer cette expérience</button>
              </div>
            ))}
          </section>

          <section className="rounded-xl border border-tk-border bg-tk-card p-5">
            <label className="text-sm text-tk-muted">Références (personnes ou marchés pouvant attester de son travail)
              <textarea rows={3} maxLength={4000} className={`${champ} mt-1`} value={f.referencesTexte} onChange={(e) => maj('referencesTexte', e.target.value)} />
            </label>
          </section>

          {/* Partie 9 · Alertes d'années, diplôme en fin de CV, CV et diplôme téléversés */}
          <PiecesExpert f={f} maj={maj} actuel={actuel} onErreur={(t) => setMessage({ ok: false, texte: t })}
            onFichier={(e) => { setListe((l) => l?.map((x) => (x.id === e.id ? e : x)) ?? l); }} />

          {message && <p className={`text-sm ${message.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600 dark:text-red-300'}`}>{message.texte}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={enCours} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-5 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
              {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer
            </button>
            {actuel && (
              <button type="button" onClick={() => telechargerCv(actuel).catch((err) => setMessage({ ok: false, texte: (err as Error).message }))}
                className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-4 py-2 text-sm font-semibold hover:bg-tk-panel hover:text-tk-accent">
                <FileDown className="h-4 w-4" /> Télécharger le CV
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
