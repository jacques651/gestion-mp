// Lot 7 · Laboratoire de prix (partie invisible de l'offre financière, jamais imprimée).
// Pour chaque ligne du devis : catégorie, prix d'achat, autres frais → transport, douane et taxes calculés →
// prix de revient → marge → prix de vente. Le « prix retenu » (libre) ou à défaut le prix de vente part dans le BPU et le devis.
import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronDown, ChevronUp, FlaskConical, Info, Loader2, Settings2 } from 'lucide-react';
import {
  CHAMPS_TAUX, LIBELLES_TAUX, calculerPrixLigne, type EntreePrix, type TauxCategorie,
} from '@domain/rules/laboratoire-prix.rules';
import { prixUnitaireEnLettres } from '@domain/rules/dqe.rules';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { enregistrerPrixLigne, enregistrerTaux, getLaboratoire, type LigneLaboratoire } from '@frontend/features/offres/laboratoire.api';

const cellule = 'w-full rounded-md border border-tk-border bg-tk-panel px-2 py-1 text-right text-sm text-tk-text outline-none focus:border-tk-accent';
const nombre = (v: string) => Number(v.replace(/[\s  ]/g, '').replace(',', '.'));
const fcfa = (n: number) => formaterMontant(Math.round(n));
type Brouillon = { categorie: string; prixAchat: string; autresFrais: string; margePct: string; prixRetenu: string };

const versBrouillon = (l: LigneLaboratoire, margeDefaut: number): Brouillon => ({
  categorie: l.entree?.categorie ?? l.categorieProposee,
  prixAchat: l.entree ? String(l.entree.prixAchat) : '',
  autresFrais: l.entree ? String(l.entree.autresFrais) : '0',
  margePct: l.entree ? String(l.entree.margePct) : String(margeDefaut),
  prixRetenu: l.entree?.prixRetenu ? String(l.entree.prixRetenu) : '',
});
const versEntree = (b: Brouillon): EntreePrix => ({
  categorie: b.categorie, prixAchat: nombre(b.prixAchat) || 0, autresFrais: nombre(b.autresFrais) || 0,
  margePct: nombre(b.margePct) || 0, prixRetenu: b.prixRetenu.trim() ? nombre(b.prixRetenu) : null,
});

/** Réglage des taux par catégorie (pré-remplis, modifiables, propres à l'entreprise). */
function ReglageTaux({ taux, onMaj, onErreur }: { taux: TauxCategorie[]; onMaj: (t: TauxCategorie[]) => void; onErreur: (m: string) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [edition, setEdition] = useState<Record<string, TauxCategorie>>({});
  const val = (t: TauxCategorie) => edition[t.code] ?? t;
  const changer = (t: TauxCategorie, k: (typeof CHAMPS_TAUX)[number], v: string) => setEdition((x) => ({ ...x, [t.code]: { ...val(t), [k]: nombre(v) || 0 } }));
  const sauver = (t: TauxCategorie) => void enregistrerTaux(val(t)).then((r) => { onMaj(r); setEdition((x) => { const { [t.code]: _, ...reste } = x; return reste; }); }).catch((e) => onErreur((e as Error).message));
  return (
    <div className="w-full rounded-xl border border-tk-border bg-tk-card">
      <button type="button" onClick={() => setOuvert(!ouvert)} className="flex w-full items-center gap-2 p-4 text-left">
        <Settings2 className="h-5 w-5 text-tk-accent" />
        <span className="flex-1"><span className="block font-semibold">Taux par catégorie de matériel</span>
          <span className="block text-xs text-tk-muted">Pré-remplis (tarif UEMOA usuel) : vérifiez-les et adaptez-les. Les droits et taxes s’appliquent sur la valeur rendue (achat + transport).</span></span>
        {ouvert ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {ouvert && (
        <div className="w-full overflow-x-auto border-t border-tk-border">
          <table className="w-full text-sm">
            <thead className="text-tk-muted"><tr><th className="p-2 text-left">Catégorie</th>{CHAMPS_TAUX.map((k) => <th key={k} className="p-2 text-right">{LIBELLES_TAUX[k]} (%)</th>)}<th className="p-2" /></tr></thead>
            <tbody>
              {taux.map((t) => (
                <tr key={t.code} className="border-t border-tk-border">
                  <td className="p-2">{t.libelle}</td>
                  {CHAMPS_TAUX.map((k) => <td key={k} className="w-24 p-1"><input inputMode="decimal" aria-label={`${LIBELLES_TAUX[k]} · ${t.libelle}`} className={cellule} value={String(val(t)[k])} onChange={(e) => changer(t, k, e.target.value)} /></td>)}
                  <td className="p-2">{edition[t.code] && <button type="button" onClick={() => sauver(t)} className="inline-flex items-center gap-1 rounded-md bg-tk-accent px-2 py-1 text-xs font-semibold text-white"><Check className="h-3.5 w-3.5" /> Enregistrer</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function LaboratoirePrixPage() {
  const id = Number(useParams().id);
  const [taux, setTaux] = useState<TauxCategorie[]>([]);
  const [lignes, setLignes] = useState<LigneLaboratoire[] | null>(null);
  const [brouillons, setBrouillons] = useState<Record<number, Brouillon>>({});
  const [margeDefaut, setMargeDefaut] = useState(15);
  const [detail, setDetail] = useState<number | null>(null);
  const [enCours, setEnCours] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    getLaboratoire(id).then((r) => { setTaux(r.taux); setLignes(r.lignes); setBrouillons(Object.fromEntries(r.lignes.map((l) => [l.ligneId, versBrouillon(l, 15)]))); })
      .catch((e) => setErreur((e as Error).message));
  }, [id]);

  const tauxDe = (code: string) => taux.find((t) => t.code === code) ?? taux[0];
  const calculs = useMemo(() => Object.fromEntries((lignes ?? []).map((l) => {
    const b = brouillons[l.ligneId];
    return [l.ligneId, b && b.prixAchat.trim() && taux.length ? calculerPrixLigne(versEntree(b), tauxDe(b.categorie)) : null];
  })), [lignes, brouillons, taux]); // eslint-disable-line react-hooks/exhaustive-deps

  const modifie = (l: LigneLaboratoire) => {
    const b = brouillons[l.ligneId];
    // « Reporter » seulement quand un prix d'achat est saisi et diffère de l'enregistrement
    return !!b && !!b.prixAchat.trim() && JSON.stringify(versEntree(b)) !== JSON.stringify(l.entree);
  };
  const maj = (ligneId: number, k: keyof Brouillon, v: string) => setBrouillons((x) => ({ ...x, [ligneId]: { ...x[ligneId], [k]: v } }));
  async function enregistrer(l: LigneLaboratoire) {
    const b = brouillons[l.ligneId];
    if (!b?.prixAchat.trim()) return setErreur(`Ligne ${l.numItem} : saisissez le prix d’achat.`);
    setEnCours(l.ligneId); setErreur(null);
    try {
      const r = await enregistrerPrixLigne(id, l.ligneId, versEntree(b));
      setLignes((ls) => ls!.map((x) => (x.ligneId === r.ligneId ? r : x)));
    } catch (e) { setErreur((e as Error).message); } finally { setEnCours(null); }
  }
  const appliquerMarge = () => setBrouillons((x) => Object.fromEntries(Object.entries(x).map(([k, b]) => [k, { ...b, margePct: String(margeDefaut) }])));

  const totaux = (lignes ?? []).reduce((s, l) => {
    const c = calculs[l.ligneId];
    return c ? { revient: s.revient + c.prixRevient * l.quantite, offre: s.offre + c.prixFinal * l.quantite } : s;
  }, { revient: 0, offre: 0 });
  const etudiees = (lignes ?? []).filter((l) => l.entree).length;

  return (
    <div className="mx-auto w-full space-y-6">
      <Link to={`/marches/${id}`} className="inline-flex items-center gap-1.5 text-sm text-tk-muted hover:text-tk-accent"><ArrowLeft className="h-4 w-4" /> Retour au projet</Link>
      <PageBanner titre="Laboratoire de prix" description="Partie invisible de l’offre financière : du prix d’achat au prix de vente. Le prix retenu de chaque ligne part automatiquement dans le BPU et le devis."
        icone={<FlaskConical className="h-5 w-5" />} />

      <p className="flex items-start gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
        <span>Pour chaque ligne : choisissez la catégorie, saisissez le prix d’achat (et d’éventuels autres frais : installation, emballage…). Le transport, la douane et les taxes se calculent, puis le prix de revient et le prix de vente avec votre marge. Mettez un <b>prix retenu</b> si vous voulez arrondir (12 500 → 13 000). Ce tableau n’est jamais imprimé.</span>
      </p>

      <ReglageTaux taux={taux} onMaj={setTaux} onErreur={setErreur} />

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-tk-border bg-tk-card p-4">
        <label className="text-sm text-tk-muted">Marge par défaut (%)
          <input inputMode="decimal" className={`${cellule} mt-1 w-28`} value={margeDefaut} onChange={(e) => setMargeDefaut(nombre(e.target.value) || 0)} />
        </label>
        <button type="button" onClick={appliquerMarge} className="rounded-lg border border-tk-accent px-3 py-1.5 text-sm font-semibold text-tk-accent">Appliquer à toutes les lignes</button>
        <div className="ml-auto grid grid-cols-3 gap-4 text-right text-sm">
          <div><p className="text-xs text-tk-muted">Lignes étudiées</p><p className="font-bold">{etudiees} / {lignes?.length ?? 0}</p></div>
          <div><p className="text-xs text-tk-muted">Coût de revient total</p><p className="font-bold">{fcfa(totaux.revient)} F</p></div>
          <div><p className="text-xs text-tk-muted">Offre HT (lignes étudiées)</p><p className="font-bold text-tk-accent">{fcfa(totaux.offre)} F</p>
            {totaux.revient > 0 && <p className="text-xs text-tk-muted">marge globale {String(Math.round(((totaux.offre - totaux.revient) / totaux.revient) * 1000) / 10).replace('.', ',')} %</p>}</div>
        </div>
      </div>

      {erreur && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{erreur}</p>}

      <div className="w-full overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
        <table className="w-full text-sm">
          <thead className="border-b border-tk-border text-tk-muted">
            <tr>
              <th className="p-2 text-left">N°</th><th className="min-w-56 p-2 text-left">Désignation</th><th className="p-2 text-right">Qté</th>
              <th className="min-w-48 p-2 text-left">Catégorie</th><th className="p-2 text-right">Prix d’achat</th><th className="p-2 text-right">Autres frais</th>
              <th className="p-2 text-right">Transport + douane + taxes</th><th className="p-2 text-right">Prix de revient</th><th className="p-2 text-right">Marge %</th>
              <th className="p-2 text-right">Prix de vente</th><th className="p-2 text-right">Prix retenu</th><th className="p-2 text-right">Dans l’offre</th><th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {lignes === null && <tr><td colSpan={13} className="p-4 text-tk-muted">Chargement…</td></tr>}
            {lignes?.length === 0 && <tr><td colSpan={13} className="p-4 text-tk-muted">Aucune ligne dans le devis : ajoutez-les d’abord sur la page du projet.</td></tr>}
            {lignes?.map((l) => {
              const b = brouillons[l.ligneId];
              const c = calculs[l.ligneId];
              if (!b) return null;
              return (
                <Fragment key={l.ligneId}>
                  <tr className="border-b border-tk-border align-middle">
                    <td className="p-2 text-tk-muted">{l.numItem}</td>
                    <td className="p-2">{l.designation}<span className="block text-xs text-tk-muted">{l.unite ?? ''}</span></td>
                    <td className="p-2 text-right">{String(l.quantite).replace('.', ',')}</td>
                    <td className="p-1">
                      <select aria-label={`Catégorie · ligne ${l.numItem}`} className="w-full rounded-md border border-tk-border bg-tk-panel px-2 py-1 text-sm" value={b.categorie} onChange={(e) => maj(l.ligneId, 'categorie', e.target.value)}>
                        {taux.map((t) => <option key={t.code} value={t.code}>{t.libelle}</option>)}
                      </select>
                    </td>
                    <td className="w-28 p-1"><input inputMode="decimal" aria-label={`Prix d’achat · ligne ${l.numItem}`} placeholder="à saisir" className={`${cellule} ${b.prixAchat ? '' : 'border-orange-500/60'}`} value={b.prixAchat} onChange={(e) => maj(l.ligneId, 'prixAchat', e.target.value)} /></td>
                    <td className="w-24 p-1"><input inputMode="decimal" aria-label={`Autres frais · ligne ${l.numItem}`} className={cellule} value={b.autresFrais} onChange={(e) => maj(l.ligneId, 'autresFrais', e.target.value)} /></td>
                    <td className="whitespace-nowrap p-2 text-right">
                      {c ? <button type="button" title="Voir le détail" onClick={() => setDetail(detail === l.ligneId ? null : l.ligneId)} className="text-tk-accent underline decoration-dotted">{fcfa(c.transport + c.taxes)}</button> : '·'}
                    </td>
                    <td className="whitespace-nowrap p-2 text-right font-semibold">{c ? fcfa(c.prixRevient) : '·'}</td>
                    <td className="w-20 p-1"><input inputMode="decimal" aria-label={`Marge · ligne ${l.numItem}`} className={cellule} value={b.margePct} onChange={(e) => maj(l.ligneId, 'margePct', e.target.value)} /></td>
                    <td className="whitespace-nowrap p-2 text-right">{c ? fcfa(c.prixVente) : '·'}</td>
                    <td className="w-28 p-1"><input inputMode="decimal" aria-label={`Prix retenu · ligne ${l.numItem}`} placeholder={c ? fcfa(c.prixVente) : ''} className={cellule} value={b.prixRetenu} onChange={(e) => maj(l.ligneId, 'prixRetenu', e.target.value)} /></td>
                    <td className="whitespace-nowrap p-2 text-right">
                      <span className="font-bold text-tk-accent">{c ? fcfa(c.prixFinal) : fcfa(l.prixActuel)}</span>
                      {c?.margeReellePct !== null && c && <span className={`block text-xs ${c.margeReellePct! < 0 ? 'text-red-600' : 'text-tk-muted'}`}>marge réelle {String(c.margeReellePct).replace('.', ',')} %</span>}
                    </td>
                    <td className="p-1">
                      {modifie(l) ? (
                        <button type="button" disabled={enCours === l.ligneId} onClick={() => void enregistrer(l)} title="Enregistrer et reporter dans le devis"
                          className="inline-flex items-center gap-1 rounded-md bg-tk-accent px-2 py-1 text-xs font-semibold text-white disabled:opacity-60">
                          {enCours === l.ligneId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Reporter
                        </button>
                      ) : l.entree ? <span title="Prix reporté dans le devis" className="text-emerald-600"><Check className="h-4 w-4" /></span> : null}
                    </td>
                  </tr>
                  {detail === l.ligneId && c && (
                    <tr className="border-b border-tk-border bg-tk-panel text-xs">
                      <td colSpan={13} className="p-3">
                        <div className="flex flex-wrap gap-x-6 gap-y-1">
                          {[['Achat', c.prixAchat], [`Transport (${tauxDe(b.categorie).transportPct} %)`, c.transport], ['Valeur rendue', c.valeurRendue],
                            [`Droit de douane (${tauxDe(b.categorie).droitDouanePct} %)`, c.droitDouane], [`Redevance statistique (${tauxDe(b.categorie).redevanceStatPct} %)`, c.redevanceStat],
                            [`PCS (${tauxDe(b.categorie).pcsPct} %)`, c.pcs], [`PC (${tauxDe(b.categorie).pcPct} %)`, c.pc], [`Transit (${tauxDe(b.categorie).transitPct} %)`, c.transit],
                            ['Autres frais', c.autresFrais], ['Prix de revient', c.prixRevient], ['Marge', c.marge], ['Prix de vente', c.prixVente]].map(([t, v]) => (
                            <span key={t as string}><span className="text-tk-muted">{t} : </span><b>{fcfa(v as number)}</b></span>
                          ))}
                        </div>
                        <p className="mt-1 text-tk-muted">En lettres (BPU) : {prixUnitaireEnLettres(c.prixFinal)}</p>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
