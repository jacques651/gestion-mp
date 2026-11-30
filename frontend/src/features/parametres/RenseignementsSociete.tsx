// Étape 3 · Renseignements sur la société (formulaire du DAO), signataire des formulaires et comptes bancaires (pied de page)
import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { getEntreprise, majEntreprise } from '@frontend/features/parametres/entreprise.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const VIDE = { anneeEnregistrement: '', categorie: '', promoteurNom: '', promoteurSexe: '', signataireNom: '', comptesBancaires: '', mandataireNom: '', mandataireQualite: '' };

export function RenseignementsSociete() {
  const [f, setF] = useState(VIDE);
  const [etat, setEtat] = useState<'attente' | 'encours' | 'fait'>('attente');
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    getEntreprise().then((e) => setF({
      anneeEnregistrement: e.anneeEnregistrement ? String(e.anneeEnregistrement) : '', categorie: e.categorie ?? '', promoteurNom: e.promoteurNom ?? '',
      promoteurSexe: e.promoteurSexe ?? '', signataireNom: e.signataireNom ?? '', comptesBancaires: e.comptesBancaires ?? '',
      mandataireNom: e.mandataireNom ?? '', mandataireQualite: e.mandataireQualite ?? '',
    })).catch(() => undefined);
  }, []);
  const maj = (k: keyof typeof VIDE) => (e: { target: { value: string } }) => { setEtat('attente'); setF({ ...f, [k]: e.target.value }); };

  async function enregistrer() {
    setErreur(null);
    setEtat('encours');
    try {
      await majEntreprise({ ...f, anneeEnregistrement: f.anneeEnregistrement ? Number(f.anneeEnregistrement) : null });
      setEtat('fait');
    } catch (e) { setErreur((e as Error).message); setEtat('attente'); }
  }

  return (
    <section className="space-y-4 rounded-xl border border-tk-border bg-tk-card p-5">
      <h2 className="font-semibold">Renseignements sur la société (formulaires du dossier)</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm text-tk-muted">Nom du signataire (gérant)
          <input className={`${champ} mt-1`} maxLength={150} placeholder="SAWADOGO Tongnoma Sonia Karelle" value={f.signataireNom} onChange={maj('signataireNom')} /></label>
        <label className="text-sm text-tk-muted">Année d’enregistrement
          <input type="number" min={1900} max={new Date().getFullYear()} className={`${champ} mt-1`} value={f.anneeEnregistrement} onChange={maj('anneeEnregistrement')} /></label>
        <label className="text-sm text-tk-muted">Catégorie de l’entreprise
          <select className={`${champ} mt-1`} value={f.categorie} onChange={maj('categorie')}>
            <option value="">À préciser</option>{['Micro-entreprise', 'Petite entreprise', 'Moyenne entreprise', 'Grande entreprise'].map((c) => <option key={c}>{c}</option>)}
          </select></label>
        <label className="text-sm text-tk-muted">Promoteur (nom et prénom)
          <input className={`${champ} mt-1`} maxLength={150} value={f.promoteurNom} onChange={maj('promoteurNom')} /></label>
        <label className="text-sm text-tk-muted">Sexe du promoteur
          <select className={`${champ} mt-1`} value={f.promoteurSexe} onChange={maj('promoteurSexe')}>
            <option value="">À préciser</option><option>Féminin</option><option>Masculin</option>
          </select></label>
        {/* Procuration : à renseigner seulement si l'offre est signée par une autre personne que le gérant */}
        <label className="text-sm text-tk-muted">Mandataire (signe l’offre à la place du gérant, sinon vide)
          <input className={`${champ} mt-1`} maxLength={150} value={f.mandataireNom} onChange={maj('mandataireNom')} /></label>
        <label className="text-sm text-tk-muted">Qualité du mandataire
          <input className={`${champ} mt-1`} maxLength={100} placeholder="Directeur technique" value={f.mandataireQualite} onChange={maj('mandataireQualite')} /></label>
        <label className="text-sm text-tk-muted md:col-span-2">Comptes bancaires (pied de page, un par ligne)
          <textarea rows={3} maxLength={400} className={`${champ} mt-1`} placeholder="N° compte ECOBANK : 170258855002" value={f.comptesBancaires} onChange={maj('comptesBancaires')} /></label>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void enregistrer()} disabled={etat === 'encours'}
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {etat === 'encours' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer les renseignements
        </button>
        {etat === 'fait' && <span className="flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Enregistré</span>}
      </div>
      {erreur && <p className="text-sm text-red-600 dark:text-red-300">{erreur}</p>}
    </section>
  );
}
