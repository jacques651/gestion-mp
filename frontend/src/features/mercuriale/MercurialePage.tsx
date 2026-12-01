// Partie 13.4 · Mercuriale : consultation d'UNE mercuriale (épicentre + année) en tableau, recherche, catégories,
// et import contrôlé (un fichier d'une autre année ou d'un autre épicentre est refusé par le serveur).
import { useCallback, useEffect, useState } from 'react';
import { Database, Loader2, Search } from 'lucide-react';
import { EPICENTRES } from '@domain/entities';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { LienFichiersImportes } from '@frontend/features/dossiers/FichiersImportesPage';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { Aide, Explication } from '@frontend/components/Aide';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { consulterMercuriale, listerVersions, type ConsultationMercuriale, type VersionMercuriale } from '@frontend/features/mercuriale/mercuriale.api';
import { MercurialeImportPage } from '@frontend/features/mercuriale/MercurialeImportPage';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const ANNEE_COURANTE = new Date().getFullYear();

export function MercurialePage() {
  const [versions, setVersions] = useState<VersionMercuriale[]>([]);
  const [epicentre, setEpicentre] = useState<string>(EPICENTRES[0]);
  const [annee, setAnnee] = useState<number>(ANNEE_COURANTE);
  // Historique · version consultée (par défaut celle en vigueur)
  const [versionId, setVersionId] = useState<number | null>(null);
  const [recherche, setRecherche] = useState('');
  const [categorie, setCategorie] = useState('');
  const [donnees, setDonnees] = useState<ConsultationMercuriale | null>(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);

  // Mercuriales disponibles ; la première fois, on se place sur la plus récente de l'épicentre choisi
  const chargerVersions = useCallback(async () => {
    try {
      const v = await listerVersions();
      setVersions(v);
      return v;
    } catch (e) { setErreur(e); return []; }
  }, []);
  useEffect(() => {
    void chargerVersions().then((v) => {
      const recente = v.find((x) => x.epicentre === EPICENTRES[0] && x.enVigueur) ?? v.find((x) => x.enVigueur) ?? v[0];
      if (recente) { setEpicentre(recente.epicentre); setAnnee(recente.anneeVersion); setVersionId(recente.id || null); }
    });
  }, [chargerVersions]);

  const versionsEpicentre = versions.filter((v) => v.epicentre === epicentre);
  const version = versionsEpicentre.find((v) => (versionId ? v.id === versionId : v.anneeVersion === annee)) ?? versionsEpicentre.find((v) => v.anneeVersion === annee);

  // Filtrage strict côté serveur : seulement les articles de l'épicentre ET de l'année choisis (300 ms après la frappe)
  useEffect(() => {
    if (!version) { setDonnees(null); return; }
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => {
      setChargement(true);
      consulterMercuriale(epicentre, annee, recherche, categorie, ctrl.signal, version.id || undefined)
        .then((d) => { setDonnees(d); setErreur(null); })
        .catch((e) => { if ((e as Error).name !== 'AbortError') setErreur(e); })
        .finally(() => { if (!ctrl.signal.aborted) setChargement(false); });
    }, 300);
    return () => { clearTimeout(minuteur); ctrl.abort(); };
  }, [epicentre, annee, recherche, categorie, version]);

  // Nouvel épicentre : année la plus récente disponible, catégorie remise à zéro
  function choisirEpicentre(e: string) {
    setEpicentre(e);
    setCategorie('');
    const v = versions.find((x) => x.epicentre === e && x.enVigueur) ?? versions.find((x) => x.epicentre === e);
    if (v) { setAnnee(v.anneeVersion); setVersionId(v.id || null); }
  }

  return (
    <div className="max-w-6xl space-y-6">
      <PageBanner titre="Mercuriale des prix" description="Prix de référence officiels par épicentre et par année"
        icone={<Database className="h-5 w-5" />} />
      {/* Historique · toutes les mercuriales et tous les DAO importés restent téléchargeables */}
      <LienFichiersImportes />

      <Explication>
        Choisissez l’épicentre (ville du lieu d’exécution) et l’année : seuls les articles de cette mercuriale sont affichés
        et utilisés pour contrôler vos prix. Un fichier d’une autre année ou d’un autre épicentre est refusé à l’import.
      </Explication>

      {erreur != null && <ErreurChargement erreur={erreur} />}

      {/* Choix de la mercuriale et filtres */}
      <section className="grid gap-4 rounded-xl border border-tk-border bg-tk-card p-5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm text-tk-muted">Épicentre<Aide texte="Ville de référence : celle du lieu d’exécution du marché." />
          <select className={`${champ} mt-1`} value={epicentre} onChange={(e) => choisirEpicentre(e.target.value)}>
            {EPICENTRES.map((ep) => {
              const n = versions.filter((v) => v.epicentre === ep).length;
              return <option key={ep} value={ep}>{ep}{n ? '' : ' (aucune mercuriale)'}</option>;
            })}
          </select>
        </label>
        <label className="text-sm text-tk-muted">Année<Aide texte="Chaque import est conservé. La mercuriale en vigueur (la plus récente) contrôle vos prix ; les autres restent consultables." />
          <select className={`${champ} mt-1`} value={version ? `${version.id}|${version.anneeVersion}` : ''} disabled={!versionsEpicentre.length}
            onChange={(e) => { const [i, a] = e.target.value.split('|').map(Number); setVersionId(i || null); setAnnee(a); setCategorie(''); }}>
            {versionsEpicentre.length ? versionsEpicentre.map((v) => (
              <option key={`${v.id}|${v.anneeVersion}`} value={`${v.id}|${v.anneeVersion}`}>
                {v.anneeVersion}{v.importeLe ? ` · importée le ${new Date(v.importeLe).toLocaleDateString('fr-FR')}` : ''}{v.enVigueur ? ' (en vigueur)' : ''}
              </option>
            )) : <option value="">Aucune</option>}
          </select>
          {version && !version.enVigueur && <span className="mt-1 block text-xs text-orange-600 dark:text-orange-300">Ancienne version : consultation seulement.</span>}
        </label>
        <label className="text-sm text-tk-muted">Rechercher
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-tk-muted" />
            <input type="search" className={`${champ} pl-9`} value={recherche} onChange={(e) => setRecherche(e.target.value)}
              placeholder="Code ou désignation" disabled={!version} />
          </span>
        </label>
        <label className="text-sm text-tk-muted">Catégorie<Aide texte="Chapitre de la mercuriale : début du code article (12 pour 12.04)." />
          <select className={`${champ} mt-1`} value={categorie} onChange={(e) => setCategorie(e.target.value)} disabled={!donnees?.categories.length}>
            <option value="">Toutes</option>
            {donnees?.categories.map((c) => <option key={c} value={c}>Chapitre {c}</option>)}
          </select>
        </label>
      </section>

      {/* Tableau de la mercuriale choisie */}
      <section className="overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          <p className="font-semibold">{version ? `Mercuriale ${epicentre} ${annee}` : `Aucune mercuriale ${epicentre} n’est importée`}</p>
          {donnees && <p className="text-tk-muted">{chargement && <Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />}{donnees.articles.length} article(s) affiché(s) sur {donnees.total}</p>}
        </div>
        <table className="w-full min-w-[48rem] table-fixed text-left text-sm">
          <colgroup><col className="w-[10%]" /><col className="w-[42%]" /><col className="w-[12%]" /><col className="w-[12%]" /><col className="w-[12%]" /><col className="w-[12%]" /></colgroup>
          <thead className="border-y border-tk-border text-tk-muted">
            <tr><th className="px-3 py-2">Code</th><th className="px-3 py-2">Désignation</th><th className="px-3 py-2">Unité</th>
              <th className="px-3 py-2 text-right">Prix min</th><th className="px-3 py-2 text-right">Prix moyen</th><th className="px-3 py-2 text-right">Prix max</th></tr>
          </thead>
          <tbody>
            {!version && <tr><td colSpan={6} className="p-4 text-tk-muted">Importez la mercuriale de cet épicentre ci-dessous (administrateur).</td></tr>}
            {version && donnees?.articles.length === 0 && <tr><td colSpan={6} className="p-4 text-tk-muted">Aucun article ne correspond à la recherche.</td></tr>}
            {donnees?.articles.map((a) => (
              <tr key={a.id} className="border-b border-tk-border last:border-0 hover:bg-tk-panel/50">
                <td className="px-3 py-2 font-mono text-xs">{a.codeArticle}</td>
                <td className="px-3 py-2"><p className="line-clamp-2 break-words" title={a.designation}>{a.designation}</p></td>
                <td className="px-3 py-2">{a.unite}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formaterMontant(a.prixMinimum)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formaterMontant(a.prixMoyen)}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{formaterMontant(a.prixMaximum)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Import (administrateur) : épicentre et année repris de la sélection ci-dessus */}
      <MercurialeImportPage epicentreInitial={epicentre} anneeInitiale={annee}
        onImporte={(e, a) => { void chargerVersions().then(() => { setEpicentre(e); setAnnee(a); }); }} />
    </div>
  );
}
