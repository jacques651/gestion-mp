// Partie 8 — Création d'un groupement d'entreprises pour un marché
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Users, Plus, Trash2, Loader2, Search, ArrowLeft } from 'lucide-react';
import type { EntrepriseDetail, MarcheVue } from '@domain/entities';
import { consoliderCapacites, validerGroupement, type MembreGroupementSaisi, type TypeGroupement } from '@domain/rules/groupement.rules';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { getMarche } from '@frontend/features/marches/marches.api';
import { getEntreprise } from '@frontend/features/parametres/entreprise.api';
import { chercherPartenaire, creerGroupement, telechargerAccord } from '@frontend/features/groupements/groupements.api';
import { uneLigne } from '@domain/utils/texte';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-2.5 py-1.5 text-sm text-tk-text outline-none focus:border-tk-accent disabled:opacity-70';

type Ligne = { ifu: string; raisonSociale: string; partTravaux: string; chiffreAffairesMoyen: string; materielCles: string; experiencesSimilaires: string; recherche?: string };
const vide = (): Ligne => ({ ifu: '', raisonSociale: '', partTravaux: '', chiffreAffairesMoyen: '', materielCles: '', experiencesSimilaires: '' });
const n = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(/\s/g, '').replace(',', '.')));
const versSaisie = (l: Ligne): MembreGroupementSaisi => ({
  ifu: l.ifu.trim().toUpperCase(), raisonSociale: l.raisonSociale.trim(), partTravaux: n(l.partTravaux),
  chiffreAffairesMoyen: n(l.chiffreAffairesMoyen), materielCles: n(l.materielCles), experiencesSimilaires: n(l.experiencesSimilaires),
});

export function CreateGroupementPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const [marche, setMarche] = useState<MarcheVue | null>(null);
  const [moi, setMoi] = useState<EntrepriseDetail | null>(null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  const [type, setType] = useState<TypeGroupement>('SOLIDAIRE');
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getMarche(id), getEntreprise()]).then(([d, e]) => {
      setMarche(d.marche);
      setMoi(e);
      // 1re ligne : votre entreprise, mandataire du groupement
      setLignes([{ ...vide(), ifu: e.ifu ?? '', raisonSociale: e.raisonSociale, partTravaux: '60' }, { ...vide(), partTravaux: '40' }]);
    }).catch(setErreurChargement);
  }, [id]);

  const maj = (i: number, k: keyof Ligne, v: string) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  // Recherche d'un partenaire déjà connu par son IFU (renvoie seulement la raison sociale)
  async function chercher(i: number) {
    const ifu = lignes[i].ifu.trim();
    if (!ifu) return;
    maj(i, 'recherche', 'en cours');
    try {
      const r = await chercherPartenaire(ifu);
      setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, raisonSociale: r.raisonSociale ?? l.raisonSociale, recherche: r.trouve ? 'trouvée' : 'nouvelle' } : l)));
    } catch { maj(i, 'recherche', ''); }
  }

  const saisies = lignes.map(versSaisie);
  const problemes = moi ? validerGroupement(type, saisies, moi.ifu ?? '') : [];
  const capacites = consoliderCapacites(saisies);

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (problemes.length) return setErreur(problemes.join(', '));
    setErreur(null);
    setEnCours(true);
    try {
      const g = await creerGroupement(id, { type, membres: saisies });
      await telechargerAccord(g.id, marche!.numeroDao); // Partie 8.2 : accord généré et téléchargé
      navigate(`/marches/${id}`);
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  if (erreurChargement != null) return <div className="max-w-4xl"><ErreurChargement erreur={erreurChargement} /></div>;
  if (!marche || !moi) return <p className="flex items-center gap-2 text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>;

  return (
    <div className="max-w-6xl space-y-6">
      <Link to={`/marches/${id}`} className="inline-flex items-center gap-1.5 text-sm text-tk-muted hover:text-tk-accent"><ArrowLeft className="h-4 w-4" /> Retour au marché</Link>
      <PageBanner titre="Créer un groupement" description={`${uneLigne(marche.numeroDao)} · ${uneLigne(marche.objetMarche)}`} icone={<Users className="h-5 w-5" />} />

      <form onSubmit={soumettre} className="space-y-5">
        <section className="flex flex-wrap gap-3 rounded-xl border border-tk-border bg-tk-card p-5">
          <p className="w-full font-semibold">Type de groupement</p>
          {([['SOLIDAIRE', 'Solidaire', 'Chaque membre est engagé pour la totalité du marché'],
            ['CONJOINT', 'Conjoint', 'Chaque membre est engagé pour sa part ; le mandataire est solidaire des autres']] as const).map(([v, titre, aide]) => (
            <label key={v} className={`flex min-w-64 flex-1 cursor-pointer items-start gap-3 rounded-lg border p-3 ${type === v ? 'border-tk-accent' : 'border-tk-border'}`}>
              <input type="radio" name="type" className="mt-1" checked={type === v} onChange={() => setType(v)} />
              <span><span className="font-semibold">{titre}</span><br /><span className="text-xs text-tk-muted">{aide}</span></span>
            </label>
          ))}
        </section>

        <section className="overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-tk-border text-tk-muted">
              <tr><th className="p-3">IFU</th><th className="p-3">Raison sociale</th><th className="p-3">Part (%)</th><th className="p-3">CA moyen (FCFA)</th><th className="p-3">Matériel clé</th><th className="p-3">Expériences</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {lignes.map((l, i) => (
                <tr key={i} className="border-b border-tk-border align-top last:border-0">
                  <td className="w-44 p-2">
                    <div className="flex gap-1">
                      <input required className={champ} disabled={i === 0} value={l.ifu} onChange={(e) => maj(i, 'ifu', e.target.value)} onBlur={() => i > 0 && chercher(i)} placeholder="IFU" />
                      {i > 0 && <button type="button" title="Rechercher par IFU" onClick={() => chercher(i)} className="rounded-lg border border-tk-border px-2 hover:text-tk-accent"><Search className="h-4 w-4" /></button>}
                    </div>
                    {i === 0 && <p className="mt-1 text-xs font-semibold text-tk-accent">Mandataire</p>}
                    {l.recherche === 'trouvée' && <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-300">Entreprise connue</p>}
                    {l.recherche === 'nouvelle' && <p className="mt-1 text-xs text-tk-muted">Nouveau partenaire</p>}
                  </td>
                  <td className="min-w-48 p-2"><input required className={champ} disabled={i === 0} value={l.raisonSociale} onChange={(e) => maj(i, 'raisonSociale', e.target.value)} placeholder="Raison sociale" /></td>
                  <td className="w-24 p-2"><input required inputMode="decimal" className={champ} value={l.partTravaux} onChange={(e) => maj(i, 'partTravaux', e.target.value)} /></td>
                  <td className="w-40 p-2"><input inputMode="decimal" className={champ} value={l.chiffreAffairesMoyen} onChange={(e) => maj(i, 'chiffreAffairesMoyen', e.target.value)} placeholder="0" /></td>
                  <td className="w-24 p-2"><input inputMode="numeric" className={champ} value={l.materielCles} onChange={(e) => maj(i, 'materielCles', e.target.value)} placeholder="0" /></td>
                  <td className="w-24 p-2"><input inputMode="numeric" className={champ} value={l.experiencesSimilaires} onChange={(e) => maj(i, 'experiencesSimilaires', e.target.value)} placeholder="0" /></td>
                  <td className="p-2">{i > 0 && lignes.length > 2 && (
                    <button type="button" title="Retirer" onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))} className="rounded-md p-1.5 text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button>)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-tk-border font-semibold">
              <tr>
                <td className="p-3" colSpan={2}>
                  <button type="button" onClick={() => setLignes((ls) => [...ls, vide()])} className="inline-flex items-center gap-1.5 text-sm font-semibold text-tk-accent"><Plus className="h-4 w-4" /> Ajouter un membre</button>
                </td>
                <td className={`p-3 ${Math.abs(capacites.totalParts - 100) > 0.01 ? 'text-red-600 dark:text-red-300' : 'text-emerald-600 dark:text-emerald-300'}`}>{capacites.totalParts} %</td>
                <td className="p-3">{formaterMontant(capacites.chiffreAffairesMoyen)}</td>
                <td className="p-3">{capacites.materielCles}</td>
                <td className="p-3">{capacites.experiencesSimilaires}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </section>
        <p className="text-xs text-tk-muted">Dernière ligne : capacités consolidées du groupement (somme des membres). Les parts doivent totaliser 100 %.</p>

        {(erreur || problemes.length > 0) && (
          <p className="text-sm text-orange-700 dark:text-orange-300">{erreur ?? `À corriger : ${problemes.join(', ')}.`}</p>
        )}
        <button type="submit" disabled={enCours || problemes.length > 0}
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-5 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:cursor-not-allowed disabled:opacity-60">
          {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />} Créer le groupement
        </button>
      </form>
    </div>
  );
}
