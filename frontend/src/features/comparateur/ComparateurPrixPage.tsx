// Partie 13.3 · Comparateur de prix : prix saisi face à la mercuriale (min / moyen / max), alerte visuelle,
// option « Utiliser la mercuriale » pour les articles non référencés, et report de la ligne dans un marché.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Scale, Loader2 } from 'lucide-react';
import { EPICENTRES, type ArticleMercuriale, type MarcheVue } from '@domain/entities';
import { comparerPrix, type NiveauAlerte } from '@domain/rules/comparateur.rules';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { court, uneLigne } from '@domain/utils/texte';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Aide, Explication } from '@frontend/components/Aide';
import { consulterMercuriale, listerVersions, type VersionMercuriale } from '@frontend/features/mercuriale/mercuriale.api';
import { getMarches } from '@frontend/features/marches/marches.api';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const nombre = (v: string) => (v.trim() === '' ? NaN : Number(v.replace(/\s/g, '').replace(',', '.')));
const fcfa = (n: number) => `${formaterMontant(n)} FCFA`;

// Couleurs des niveaux d'alerte (claires et sombres)
export const STYLE_NIVEAU: Record<NiveauAlerte, { carte: string; titre: string }> = {
  ROUGE: { carte: 'border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300', titre: 'Surfacturation' },
  ORANGE: { carte: 'border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-300', titre: 'Offre anormalement basse' },
  VERT: { carte: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', titre: 'Dans la fourchette' },
  NEUTRE: { carte: 'border-tk-border bg-tk-panel text-tk-text', titre: 'Sans comparaison' },
};

export function ComparateurPrixPage() {
  const navigate = useNavigate();
  const [versions, setVersions] = useState<VersionMercuriale[]>([]);
  const [marches, setMarches] = useState<MarcheVue[]>([]);
  const [marcheId, setMarcheId] = useState('');
  const [epicentre, setEpicentre] = useState<string>(EPICENTRES[0]);
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [code, setCode] = useState('');
  const [designation, setDesignation] = useState('');
  const [quantite, setQuantite] = useState('1');
  const [prix, setPrix] = useState('');
  const [utiliserMercuriale, setUtiliserMercuriale] = useState(true);
  const [suggestions, setSuggestions] = useState<ArticleMercuriale[]>([]);
  const [article, setArticle] = useState<ArticleMercuriale | undefined>();
  const [recherche, setRecherche] = useState(false);

  useEffect(() => {
    listerVersions().then((v) => {
      setVersions(v);
      const recente = v.find((x) => x.epicentre === EPICENTRES[0]) ?? v[0];
      if (recente) { setEpicentre(recente.epicentre); setAnnee(recente.anneeVersion); }
    }).catch(() => setVersions([]));
    getMarches().then(setMarches).catch(() => setMarches([]));
  }, []);
  const anneesDispo = versions.filter((v) => v.epicentre === epicentre).map((v) => v.anneeVersion);

  // Marché choisi : on se place sur son épicentre (la mercuriale qui s'appliquera à la ligne)
  function choisirMarche(id: string) {
    setMarcheId(id);
    const m = marches.find((x) => String(x.id) === id);
    if (m) {
      setEpicentre(m.epicentreExecution);
      const a = versions.filter((v) => v.epicentre === m.epicentreExecution).map((v) => v.anneeVersion);
      if (a.length) setAnnee(a[0]);
    }
  }

  // Recherche de l'article : code exact, sinon suggestions (code ou désignation), 300 ms après la frappe
  useEffect(() => {
    setArticle(undefined);
    if (!utiliserMercuriale || !code.trim() || !anneesDispo.includes(annee)) { setSuggestions([]); return; }
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => {
      setRecherche(true);
      consulterMercuriale(epicentre, annee, code.trim(), '', ctrl.signal)
        .then((r) => {
          setSuggestions(r.articles.slice(0, 20));
          setArticle(r.articles.find((a) => a.codeArticle.toLowerCase() === code.trim().toLowerCase()));
        })
        .catch(() => setSuggestions([]))
        .finally(() => { if (!ctrl.signal.aborted) setRecherche(false); });
    }, 300);
    return () => { clearTimeout(minuteur); ctrl.abort(); };
  }, [code, epicentre, annee, utiliserMercuriale]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = nombre(prix);
  const q = nombre(quantite);
  const saisieOk = Number.isFinite(p) && p > 0 && Number.isFinite(q) && q > 0;
  const r = useMemo(() => (saisieOk ? comparerPrix(p, q, article, utiliserMercuriale) : null), [p, q, article, utiliserMercuriale, saisieOk]);

  const marche = marches.find((m) => String(m.id) === marcheId);
  const peutAjouter = !!marche && saisieOk && (utiliserMercuriale ? !!article : designation.trim() !== '');

  // Report dans le formulaire « Ajouter une ligne » du marché (contrôlé à nouveau à l'enregistrement)
  function ajouterAuMarche() {
    if (!marche) return;
    const params = new URLSearchParams({ quantite: String(q), prix: String(p) });
    if (utiliserMercuriale && article) params.set('article', article.codeArticle);
    else params.set('designation', designation.trim());
    navigate(`/marches/${marche.id}?${params}`);
  }

  return (
    <div className="max-w-6xl space-y-6">
      <PageBanner titre="Comparateur de prix" description="Votre prix unitaire face aux prix minimum, moyen et maximum de la mercuriale"
        icone={<Scale className="h-5 w-5" />} />
      <Explication>
        Saisissez un article, une quantité et votre prix unitaire HT. Rouge : prix au-dessus du maximum (surfacturation).
        Orange : prix sous 70 % du prix moyen (offre anormalement basse). Vert : prix dans la fourchette. Décochez
        « Utiliser la mercuriale » pour un article qui n’y figure pas : aucune alerte ne s’applique alors.
      </Explication>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Saisie */}
        <section className="grid content-start gap-4 rounded-xl border border-tk-border bg-tk-card p-5 sm:grid-cols-2">
          <label className="text-sm text-tk-muted sm:col-span-2">Marché (facultatif)<Aide texte="Le marché dans lequel ajouter la ligne. Son épicentre est repris automatiquement." />
            <select className={`${champ} mt-1`} value={marcheId} onChange={(e) => choisirMarche(e.target.value)}>
              <option value="">Aucun marché choisi</option>
              {marches.map((m) => <option key={m.id} value={m.id}>{uneLigne(m.numeroDao)} · {court(uneLigne(m.objetMarche), 70)}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
            <input type="checkbox" checked={utiliserMercuriale} onChange={(e) => setUtiliserMercuriale(e.target.checked)} />
            Utiliser la mercuriale
            <Aide texte="Décochez pour un article non référencé dans la mercuriale : le prix est alors accepté sans alerte, mais il devra être justifié." />
          </label>
          {utiliserMercuriale ? (
            <>
              <label className="text-sm text-tk-muted">Épicentre
                <select className={`${champ} mt-1`} value={epicentre} onChange={(e) => {
                  setEpicentre(e.target.value);
                  const a = versions.filter((v) => v.epicentre === e.target.value).map((v) => v.anneeVersion);
                  if (a.length && !a.includes(annee)) setAnnee(a[0]);
                }}>
                  {EPICENTRES.map((ep) => <option key={ep}>{ep}</option>)}
                </select>
              </label>
              <label className="text-sm text-tk-muted">Année de la mercuriale
                <select className={`${champ} mt-1`} value={annee} onChange={(e) => setAnnee(Number(e.target.value))} disabled={!anneesDispo.length}>
                  {anneesDispo.length ? anneesDispo.map((a) => <option key={a}>{a}</option>) : <option>Aucune mercuriale</option>}
                </select>
              </label>
              <label className="text-sm text-tk-muted sm:col-span-2">Code article<Aide texte="Code de la mercuriale (12.04) ou début de la désignation : choisissez dans la liste proposée." />
                <input list="articles-mercuriale" className={`${champ} mt-1`} value={code} onChange={(e) => setCode(e.target.value)} placeholder="ex : 12.04" />
                <datalist id="articles-mercuriale">
                  {suggestions.map((a) => <option key={a.id} value={a.codeArticle}>{a.designation}</option>)}
                </datalist>
              </label>
              <p className="text-xs text-tk-muted sm:col-span-2">
                {recherche ? <><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />Recherche…</>
                  : article ? `${article.designation} (${article.unite})`
                  : code.trim() ? 'Code introuvable dans cette mercuriale : choisissez une suggestion, ou décochez « Utiliser la mercuriale ».' : ''}
              </p>
            </>
          ) : (
            <label className="text-sm text-tk-muted sm:col-span-2">Désignation de l’article
              <input className={`${champ} mt-1`} value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="ex : Kit solaire 200 W" />
            </label>
          )}
          <label className="text-sm text-tk-muted">Quantité
            <input inputMode="decimal" className={`${champ} mt-1`} value={quantite} onChange={(e) => setQuantite(e.target.value)} />
          </label>
          <label className="text-sm text-tk-muted">Votre prix unitaire HT (FCFA)
            <input inputMode="decimal" className={`${champ} mt-1`} value={prix} onChange={(e) => setPrix(e.target.value)} placeholder="ex : 600000" />
          </label>
        </section>

        {/* Comparaison côte à côte */}
        <section className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-tk-border bg-tk-card p-4">
              <p className="mb-2 text-sm font-semibold">Prix mercuriale</p>
              {utiliserMercuriale && article ? (
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between"><dt className="text-tk-muted">Minimum</dt><dd className="tabular-nums">{fcfa(article.prixMinimum)}</dd></div>
                  <div className="flex justify-between"><dt className="text-tk-muted">Moyen</dt><dd className="tabular-nums">{fcfa(article.prixMoyen)}</dd></div>
                  <div className="flex justify-between font-semibold"><dt>Maximum</dt><dd className="tabular-nums">{fcfa(article.prixMaximum)}</dd></div>
                  {r?.seuilBas != null && <div className="flex justify-between text-xs"><dt className="text-tk-muted">Seuil offre basse (70 % du moyen)</dt><dd className="tabular-nums">{fcfa(r.seuilBas)}</dd></div>}
                </dl>
              ) : <p className="text-sm text-tk-muted">{utiliserMercuriale ? 'Choisissez un article.' : 'Mercuriale non utilisée.'}</p>}
            </div>
            <div className={`rounded-xl border p-4 ${r ? STYLE_NIVEAU[r.niveau].carte : 'border-tk-border bg-tk-card'}`} role="status">
              <p className="mb-2 text-sm font-semibold">Prix saisi{r ? ` · ${STYLE_NIVEAU[r.niveau].titre}` : ''}</p>
              {r ? (
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between"><dt>Prix unitaire</dt><dd className="font-semibold tabular-nums">{fcfa(p)}</dd></div>
                  <div className="flex justify-between"><dt>Total ({formaterMontant(q)})</dt><dd className="tabular-nums">{fcfa(r.totalSaisi)}</dd></div>
                  {r.ecartMoyenPct != null && <div className="flex justify-between"><dt>Écart au prix moyen</dt><dd className="tabular-nums">{r.ecartMoyenPct > 0 ? '+' : ''}{r.ecartMoyenPct.toLocaleString('fr-FR')} %</dd></div>}
                </dl>
              ) : <p className="text-sm text-tk-muted">Saisissez une quantité et un prix.</p>}
            </div>
          </div>

          {/* Jauge : zone orange (sous 70 % du moyen), verte (jusqu'au maximum), rouge (au-delà) */}
          {r?.positionPct != null && article && (
            <div aria-hidden>
              <div className="relative h-3 overflow-hidden rounded-full">
                <div className="absolute inset-y-0 left-0 bg-orange-500/60" style={{ width: `${(r.seuilBas! / (article.prixMaximum * 1.2)) * 100}%` }} />
                <div className="absolute inset-y-0 bg-emerald-500/60" style={{ left: `${(r.seuilBas! / (article.prixMaximum * 1.2)) * 100}%`, width: `${((article.prixMaximum - r.seuilBas!) / (article.prixMaximum * 1.2)) * 100}%` }} />
                <div className="absolute inset-y-0 right-0 bg-red-500/60" style={{ width: `${100 - (1 / 1.2) * 100}%` }} />
              </div>
              <div className="relative h-4"><span className="absolute -translate-x-1/2 text-xs font-bold" style={{ left: `${r.positionPct}%` }}>▲</span></div>
            </div>
          )}
          {r && <p className={`rounded-lg border p-3 text-sm ${STYLE_NIVEAU[r.niveau].carte}`}>{r.message}</p>}

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-tk-border bg-tk-card p-4">
            <button type="button" disabled={!peutAjouter} onClick={ajouterAuMarche}
              className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:cursor-not-allowed disabled:opacity-60">
              Ajouter au marché <ArrowRight className="h-4 w-4" />
            </button>
            <p className="text-xs text-tk-muted">
              {marche ? 'La ligne est pré-remplie dans le marché ; vérifiez-la puis enregistrez.' : 'Choisissez d’abord un marché en haut du formulaire.'}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
