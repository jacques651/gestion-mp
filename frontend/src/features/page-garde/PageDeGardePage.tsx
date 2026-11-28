// Partie 10 du manuel (Checklist) · Page de garde : titre, sous-titre, logo, mention de l'enveloppe, aperçu et PDF
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileDown, Loader2, Save } from 'lucide-react';
import { MENTIONS_PAGE_DE_GARDE, modelePageDeGardeDao, validerPageDeGarde, type EntrepriseDetail, type MarcheVue, type MentionPageDeGarde, type PageDeGarde } from '@domain/entities';
import { court, uneLigne } from '@domain/utils/texte';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Explication } from '@frontend/components/Aide';
import { getMarches } from '@frontend/features/marches/marches.api';
import { getEntreprise, urlLogo } from '@frontend/features/parametres/entreprise.api';
import { enregistrerPageDeGarde, lirePageDeGarde, telechargerPageDeGarde } from '@frontend/features/page-garde/page-garde.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';

/** Aperçu de la page (feuille blanche dans les deux thèmes, comme le PDF). */
export function ApercuPageDeGarde({ p, marche, entreprise, mention, logo }: { p: PageDeGarde; marche: MarcheVue; entreprise: EntrepriseDetail | null; mention: MentionPageDeGarde; logo: string | null }) {
  return (
    <div aria-label="Aperçu de la page de garde" className="mx-auto flex aspect-[210/297] w-full max-w-md flex-col items-center rounded-md border-4 border-double border-teal-700 bg-white p-6 text-center text-slate-900 shadow-sm">
      <p className="text-[11px] font-bold uppercase">{uneLigne(marche.autoriteContractante)}</p>
      {p.avecLogo && logo && <img src={logo} alt="" className="mt-4 max-h-16 max-w-[8rem] object-contain" />}
      <p className="mt-6 text-lg font-bold leading-snug text-teal-700">{p.titre || '·'}</p>
      <p className="mt-2 text-xs text-slate-600">Référence : {uneLigne(marche.numeroDao)}</p>
      {p.sousTitre && <p className="mt-3 text-sm italic">{p.sousTitre}</p>}
      {/* Partie 4 · Lot et financement du DAO */}
      {marche.lot && <p className="mt-2 text-xs font-bold uppercase">{uneLigne(marche.lot)}</p>}
      {marche.sourceFinancement && <p className="mt-1 text-[11px]">Financement : {uneLigne(marche.sourceFinancement)}</p>}
      <p className="mt-auto w-4/5 rounded bg-teal-700 px-3 py-2 text-sm font-bold text-white">{mention}</p>
      <div className="mt-auto text-[11px]">
        <p>Soumissionnaire :</p>
        <p className="text-sm font-bold uppercase">{entreprise?.raisonSociale ?? ''}</p>
        <p>IFU : {entreprise?.ifu ?? ''}</p>
      </div>
    </div>
  );
}

export function PageDeGardePage() {
  const [marches, setMarches] = useState<MarcheVue[] | null>(null);
  const [marcheId, setMarcheId] = useState<number | null>(null);
  const [p, setP] = useState<PageDeGarde | null>(null);
  const [mention, setMention] = useState<MentionPageDeGarde>('OFFRE TECHNIQUE');
  const [entreprise, setEntreprise] = useState<EntrepriseDetail | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<'enregistrer' | 'pdf' | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);

  useEffect(() => {
    getMarches().then((m) => { setMarches(m); if (m.length) setMarcheId(m[0].id); }).catch(() => setMarches([]));
    getEntreprise().then((e) => { setEntreprise(e); if (e.aUnLogo) void urlLogo().then(setLogo); }).catch(() => setEntreprise(null));
  }, []);
  useEffect(() => { if (marcheId !== null) lirePageDeGarde(marcheId).then(setP).catch((e) => setMessage({ ok: false, texte: e.message })); }, [marcheId]);

  const marche = marches?.find((m) => m.id === marcheId) ?? null;
  const problemes = p ? validerPageDeGarde(p) : [];

  async function enregistrer() {
    if (!p || marcheId === null || problemes.length) return;
    setEnCours('enregistrer'); setMessage(null);
    try { setP(await enregistrerPageDeGarde(marcheId, p)); setMessage({ ok: true, texte: 'Page de garde enregistrée : elle sera utilisée dans le dossier complet (ZIP).' }); }
    catch (e) { setMessage({ ok: false, texte: (e as Error).message }); } finally { setEnCours(null); }
  }
  async function telecharger() {
    if (!p || !marche || problemes.length) return;
    setEnCours('pdf'); setMessage(null);
    try { await enregistrerPageDeGarde(marche.id, p); await telechargerPageDeGarde(marche.id, marche.numeroDao, mention); }
    catch (e) { setMessage({ ok: false, texte: (e as Error).message }); } finally { setEnCours(null); }
  }

  return (
    <div className="max-w-6xl space-y-6">
      <PageBanner titre="Page de garde" description="Première page de chaque enveloppe du dossier de soumission" icone={<BookOpen className="h-5 w-5" />} />
      <Explication>
        Personnalisez le titre et le sous-titre pour chaque marché. Le dossier complet (ZIP) place automatiquement une page
        de garde en tête de chaque enveloppe : « DOSSIER ADMINISTRATIF » (A), « OFFRE TECHNIQUE » (B) et « OFFRE FINANCIÈRE » (C).
      </Explication>

      {marches?.length === 0 && <p className="text-tk-muted">Aucun marché : <Link to="/marches/nouveau" className="text-tk-accent underline">créez un marché</Link> d’abord.</p>}
      {marches === null && <p className="text-tk-muted"><Loader2 className="mr-1 inline h-4 w-4 animate-spin" /> Chargement…</p>}

      {marche && p && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-5">
            <label className="text-sm text-tk-muted">Marché
              <select className={`${champ} mt-1`} value={marcheId ?? ''} onChange={(e) => setMarcheId(Number(e.target.value))}>
                {marches!.map((m) => <option key={m.id} value={m.id}>{uneLigne(m.numeroDao)} · {court(uneLigne(m.objetMarche), 70)}</option>)}
              </select>
            </label>
            {/* Partie 4 · Modèle « DAO » : titre et sous-titre en capitales, comme le DAO AGRIDI */}
            {marche && (
              <button type="button" onClick={() => setP({ ...p, ...modelePageDeGardeDao(marche) })}
                className="justify-self-start rounded-lg border border-tk-border px-3 py-1.5 text-sm hover:bg-tk-panel">Appliquer le modèle DAO (« RÉPONSE AU DOSSIER… POUR LES TRAVAUX DE… »)</button>
            )}
            <label className="text-sm text-tk-muted">Titre
              <input maxLength={200} className={`${champ} mt-1`} value={p.titre} onChange={(e) => setP({ ...p, titre: e.target.value })} placeholder="Réponse au Dossier de Demande de Prix" />
            </label>
            <label className="text-sm text-tk-muted">Sous-titre
              <textarea rows={3} maxLength={600} className={`${champ} mt-1`} value={p.sousTitre} onChange={(e) => setP({ ...p, sousTitre: e.target.value })} placeholder="Travaux de construction…" />
            </label>
            <label className="flex items-center gap-2 text-sm text-tk-muted">
              <input type="checkbox" checked={p.avecLogo} onChange={(e) => setP({ ...p, avecLogo: e.target.checked })} /> Afficher le logo de l’entreprise
              {!entreprise?.aUnLogo && <Link to="/parametres/entreprise" className="text-xs text-tk-accent underline">(importer un logo)</Link>}
            </label>
            <fieldset className="text-sm text-tk-muted">
              <legend>Mention (aperçu et téléchargement)</legend>
              <div className="mt-1 flex flex-wrap gap-3">
                {MENTIONS_PAGE_DE_GARDE.map((x) => (
                  <label key={x} className="flex items-center gap-1.5"><input type="radio" name="mention" checked={mention === x} onChange={() => setMention(x)} /> {x}</label>
                ))}
              </div>
            </fieldset>
            {problemes.length > 0 && <p className="text-sm text-red-600 dark:text-red-300">À corriger : {problemes.join(', ')}.</p>}
            {message && <p className={`text-sm ${message.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600 dark:text-red-300'}`}>{message.texte}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={enregistrer} disabled={!!enCours || problemes.length > 0} className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-4 py-2 text-sm font-semibold hover:bg-tk-panel hover:text-tk-accent disabled:opacity-60">
                {enCours === 'enregistrer' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer
              </button>
              <button type="button" onClick={telecharger} disabled={!!enCours || problemes.length > 0} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
                {enCours === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Télécharger le PDF
              </button>
            </div>
          </section>
          <ApercuPageDeGarde p={p} marche={marche} entreprise={entreprise} mention={mention} logo={logo} />
        </div>
      )}
    </div>
  );
}
