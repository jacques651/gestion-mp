// Partie 3.1 du manuel (conformité) · Import d'un DAO natif : métadonnées et DQE pré-remplis, vérifiés puis enregistrés
import { Fragment, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FileUp, Loader2, Plus, Trash2, AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
import { EPICENTRES, type ArticleMercuriale, type ResultatAnalyseDao } from '@domain/entities';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { nettoyerTexte } from '@domain/utils/texte';
import { HistoriqueDaos } from '@frontend/features/dossiers/FichiersImportesPage';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { OptionImagesOcr } from '@frontend/features/offres/OptionImagesOcr';
import { ParametresLot } from '@frontend/features/offres/ParametresLot';
import { ChampsProjet, PROJET_VIDE, lireProjetAdresse, versApiProjet } from '@frontend/features/offres/ChampsProjet';
import { detecterProcedure } from '@domain/rules/procedure.rules';
import { analyserDao as analyserDaoApi } from '@frontend/features/offres/dao.api';
import { ErreurApi } from '@frontend/lib/http';
import { ajouterLigne, creerMarche, getArticlesMercuriale } from '@frontend/features/marches/marches.api';
import { compterPagesPdf, estimationOcr } from '@domain/utils/ocr';

const champ = 'w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent';
const cellule = 'w-full rounded-md border border-tk-border bg-tk-panel px-2 py-1.5 text-sm text-tk-text outline-none focus:border-tk-accent';
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const nombre = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.'));
const normaliser = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ');

// Partie 3.1 du manuel (conformité) · Étapes affichées pendant l'analyse, avec durée estimée (ms) pour la barre
type Etape = 'natif' | 'ocr' | 'tableaux';
const ETAPES: Record<Etape, { libelle: string; debut: number; fin: number; duree: number }> = {
  natif: { libelle: 'Analyse du PDF…', debut: 0, fin: 30, duree: 3000 },
  ocr: { libelle: 'Scan détecté. OCR en cours…', debut: 30, fin: 90, duree: 30000 },
  tableaux: { libelle: 'Extraction des tableaux…', debut: 90, fin: 100, duree: 600 },
};

/** Barre de progression estimée : avance vers la fin de l'étape sans jamais l'atteindre avant la réponse. */
// Partie 3.1 · Pour l'OCR, la durée de référence suit le nombre de pages (20 s par page, au milieu de la fourchette)
function useProgression(etape: Etape | null, pages: number | null): number {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!etape) { setP(0); return; }
    const { debut, fin } = ETAPES[etape];
    const duree = etape === 'ocr' && pages ? pages * 20_000 : ETAPES[etape].duree;
    const t0 = Date.now();
    setP(debut);
    const id = setInterval(() => {
      const x = (Date.now() - t0) / duree;
      setP(debut + (fin - debut) * (1 - Math.exp(-2.5 * x)) * 0.97);
    }, 200);
    return () => clearInterval(id);
  }, [etape, pages]);
  return p;
}

type Ligne = { numero?: string; chapitre?: string; sousChapitre?: string; designation: string; unite: string; quantite: string; prix: string; articleId: string };

/** Article de la mercuriale le plus proche (mots communs avec la désignation), ou '' si aucun. */
function rapprocher(designation: string, articles: ArticleMercuriale[]): string {
  const mots = new Set(normaliser(designation).split(/\s+/).filter((m) => m.length > 2));
  let meilleur = { id: '', score: 0 };
  for (const a of articles) {
    const score = normaliser(a.designation).split(/\s+/).filter((m) => mots.has(m)).length;
    if (score > meilleur.score) meilleur = { id: String(a.id), score };
  }
  return meilleur.score >= 2 ? meilleur.id : '';
}

/** Message lisible d'une erreur API (400, 500) ou réseau. */
function messageErreur(e: unknown): string {
  if (e instanceof TypeError) return 'serveur injoignable, vérifiez que GESTION_MP est démarré.';
  const m = e instanceof Error ? e.message : String(e);
  return /[.!?]$/.test(m) ? m : `${m}.`;
}

export function ImportDaoPage() {
  const navigate = useNavigate();
  const entree = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  // Historique en bas de page : rechargé après chaque import (nouvelle ligne surlignée)
  const [versionHistorique, setVersionHistorique] = useState(0);
  const [analyse, setAnalyse] = useState<'attente' | 'encours' | 'faite'>('attente');
  const [nomFichier, setNomFichier] = useState('');
  const [erreurAnalyse, setErreurAnalyse] = useState<unknown>(null);
  const [etape, setEtape] = useState<Etape | null>(null);
  // Partie 3.1 · Nombre de pages du PDF et début de l'OCR, pour estimer le temps restant
  const [pages, setPages] = useState<number | null>(null);
  const [debutOcr, setDebutOcr] = useState<number | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  useEffect(() => {
    if (etape !== 'ocr') return;
    const id = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(id);
  }, [etape]);
  const progression = useProgression(etape, pages);
  const [resultat, setResultat] = useState<ResultatAnalyseDao | null>(null);

  const [f, setF] = useState({ numeroDao: '', objetMarche: '', autoriteContractante: '', nomPrm: '', dateLimite: '', heure: '09:00', epicentre: EPICENTRES[0] as string, caution: '',
    // Partie 6 · Lot retenu, enveloppe prévisionnelle, financement et choix des prix (mercuriale ou libres)
    lot: '', previsionnel: '', source: '', utiliserMercuriale: true, delai: '' });
  const [lotChoisi, setLotChoisi] = useState<number | null>(null);
  // Priorité 3 · Lecture par OCR du texte des images d'un DAO natif (plus lent)
  const [lireImages, setLireImages] = useState(false);
  const analyserDao = (fichier: File, ocr: boolean) => analyserDaoApi(fichier, ocr, lireImages);
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [articles, setArticles] = useState<ArticleMercuriale[]>([]);
  const [creation, setCreation] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  // Projet · type de procédure (déduit du numéro du DAO) et nature du marché
  const [adresse] = useSearchParams();
  const [projet, setProjet] = useState(() => lireProjetAdresse(adresse));
  // Marché déjà créé si une ligne a été refusée ensuite (évite de le recréer en double)
  const [marcheCree, setMarcheCree] = useState<number | null>(null);

  // Articles de la mercuriale de l'épicentre choisi, et rapprochement automatique des lignes
  useEffect(() => {
    getArticlesMercuriale(f.epicentre).then((a) => {
      setArticles(a);
      setLignes((ls) => ls.map((l) => ({ ...l, articleId: l.articleId && a.some((x) => String(x.id) === l.articleId) ? l.articleId : rapprocher(l.designation, a) })));
    }).catch(() => setArticles([]));
  }, [f.epicentre]);

  async function analyser(fichier: File | undefined) {
    if (!fichier) return;
    setNomFichier(fichier.name);
    setErreurAnalyse(null);
    setErreur(null);
    setMarcheCree(null);
    // Partie 3.1 · PDF ou document Word (.docx)
    const estDocx = /\.docx$/i.test(fichier.name);
    if (!estDocx && !/\.pdf$/i.test(fichier.name) && fichier.type !== 'application/pdf') {
      setErreurAnalyse(new Error('Choisissez un fichier PDF ou Word (.docx).'));
      return;
    }
    setAnalyse('encours');
    setPages(null);
    setDebutOcr(null);
    // Lecture locale du nombre de pages (aucun envoi), utilisée seulement si l'OCR est nécessaire
    if (!estDocx) void fichier.arrayBuffer().then((b) => setPages(compterPagesPdf(new Uint8Array(b)))).catch(() => setPages(null));
    try {
      // 1. Mode natif (par défaut, rapide). 2. Si le serveur signale un scan : relance avec OCR.
      setEtape('natif');
      let r: ResultatAnalyseDao;
      try {
        r = await analyserDao(fichier, false);
      } catch (e) {
        if (!(e instanceof ErreurApi && e.code === 'SCAN_DETECTE')) throw e;
        setEtape('ocr');
        setDebutOcr(Date.now());
        setMaintenant(Date.now());
        r = await analyserDao(fichier, true);
      }
      setEtape('tableaux');
      await new Promise((ok) => setTimeout(ok, 400));
      const m = r.metadonnees;
      // Partie 3.1 : nettoyer à réception, sans perturber la frappe dans les champs contrôlés.
      setResultat({ ...r, texteComplet: nettoyerTexte(r.texteComplet), avertissements: r.avertissements.map(nettoyerTexte) });
      setF((x) => ({
        ...x, numeroDao: nettoyerTexte(m.numeroDao ?? ''), objetMarche: nettoyerTexte(m.objet ?? ''),
        autoriteContractante: nettoyerTexte(m.autorite ?? ''), nomPrm: nettoyerTexte(m.nomPrm ?? ''),
        dateLimite: nettoyerTexte(m.dateLimite ?? ''), heure: nettoyerTexte(m.heureLimite ?? '09:00'), caution: m.caution !== undefined ? String(m.caution) : '',
      }));
      // Choix fait dans « Créer un nouveau projet » conservé ; sinon procédure déduite du DAO
      setProjet((p) => (p.typeProcedure ? p : { ...PROJET_VIDE, natureMarche: p.natureMarche, typeProcedure: detecterProcedure(`${m.numeroDao ?? ''} ${m.objet ?? ''}`) ?? '' }));
      // Partie 3.1 · Plusieurs lots : le 1er est proposé, avec son enveloppe, sa caution et son DQE
      const lots = m.lots ?? [];
      if (lots.length) choisirLot(r, lots[0].numero);
      else {
        setLotChoisi(null);
        setF((x) => ({ ...x, source: nettoyerTexte(m.sourceFinancement ?? ''), delai: m.delaiJours ? String(m.delaiJours) : '' }));
        setLignes(versLignes(r.tableaux.flatMap((t) => t.lignes)));
      }
      setAnalyse('faite');
      setVersionHistorique((v) => v + 1);
    } catch (e) {
      setErreurAnalyse(e);
      setAnalyse('attente');
    } finally {
      setEtape(null);
    }
  }

  const versLignes = (ls: ResultatAnalyseDao['tableaux'][number]['lignes']): Ligne[] => ls.map((l) => ({
    numero: l.numero ? nettoyerTexte(l.numero) : undefined,
    // Étape 2 · Chapitre et sous-chapitre du DQE (sous-totaux du devis)
    chapitre: l.chapitre ? nettoyerTexte(l.chapitre) : undefined, sousChapitre: l.sousChapitre ? nettoyerTexte(l.sousChapitre) : undefined,
    designation: nettoyerTexte(l.designation), unite: nettoyerTexte(l.unite), quantite: String(l.quantite).replace('.', ','), prix: '', // format français (238,913)
    articleId: rapprocher(nettoyerTexte(l.designation), articles),
  }));

  /** Partie 3.1 · Lot retenu : intitulé, enveloppe prévisionnelle HT, caution, financement et lignes de son DQE. */
  function choisirLot(r: ResultatAnalyseDao, numero: number) {
    const lot = r.metadonnees.lots?.find((l) => l.numero === numero);
    if (!lot) return;
    setLotChoisi(numero);
    setF((x) => ({
      ...x,
      lot: `Lot ${lot.numero}${lot.intitule ? ` : ${nettoyerTexte(lot.intitule)}` : ''}`,
      previsionnel: lot.montantHT ? String(lot.montantHT) : '',
      caution: lot.caution !== undefined ? String(lot.caution) : x.caution,
      source: nettoyerTexte(lot.source ?? r.metadonnees.sourceFinancement ?? ''),
      // Planning · délai du lot, sinon délai commun du DAO
      delai: String(lot.delaiJours ?? r.metadonnees.delaiJours ?? ''),
    }));
    const t = lot.tableau !== undefined ? r.tableaux[lot.tableau] : undefined;
    setLignes(versLignes(t ? t.lignes : r.tableaux.flatMap((x) => x.lignes)));
  }

  const deposer = (e: DragEvent) => { e.preventDefault(); setSurvol(false); void analyser(e.dataTransfer.files[0]); };
  const maj = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const majLigne = (i: number, k: keyof Ligne, v: string) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

  async function creer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    // Contrôles avant envoi (repris par le serveur)
    // Date limite facultative : contrôlée seulement si elle est saisie
    if (f.dateLimite && f.dateLimite < aujourdhui()) return setErreur('La date limite de dépôt doit être aujourd’hui ou plus tard.');
    if (!(nombre(f.caution) > 0)) return setErreur('Le montant de la caution doit être positif.');
    // Import DAO · prix facultatifs : ils se saisissent ensuite sur le Détail marché (signalés par la checklist)
    const invalide = lignes.findIndex((l) => !l.designation.trim() || !(nombre(l.quantite) > 0) || (l.prix.trim() !== '' && !(nombre(l.prix) >= 0)));
    if (invalide >= 0) return setErreur(`Ligne ${invalide + 1} : désignation et quantité obligatoires, prix positif s'il est saisi.`);

    // Partie 3.1 du manuel (conformité) · Le marché peut être créé avec 0 ligne : les lignes s'ajoutent ensuite sur sa page
    let id = marcheCree;
    try {
      if (id === null) {
        setCreation('Création du marché…');
        const m = await creerMarche({
          numeroDao: f.numeroDao.trim(), objetMarche: f.objetMarche.trim(), autoriteContractante: f.autoriteContractante.trim(), nomPrm: f.nomPrm.trim(),
          epicentreExecution: f.epicentre, dateLimiteDepot: f.dateLimite ? `${f.dateLimite}T${f.heure || '09:00'}` : null, montantCautionExige: nombre(f.caution),
          ...versApiProjet(projet),
          utiliserMercuriale: f.utiliserMercuriale, lot: f.lot.trim() || undefined, sourceFinancement: f.source.trim() || undefined,
          ...(nombre(f.previsionnel) > 0 ? { montantPrevisionnelHT: nombre(f.previsionnel) } : {}),
          ...(Number.isInteger(Number(f.delai)) && Number(f.delai) > 0 ? { delaiExecutionJours: Number(f.delai) } : {}),
          // Archives · DAO d'origine conservé à l'analyse
          ...(resultat?.fichierDao ? { fichierDao: resultat.fichierDao, nomFichierDao: resultat.nomFichierDao } : {}),
          // Lettre de soumission · modèle du DAO repris tel quel
          ...(resultat?.modeleLettre ? { modeleLettre: resultat.modeleLettre } : {}),
          // Partie 10 · Tableaux sans unité (hors DQE des lots) : matériel minimum exigé par le DAO
          materielExige: (resultat?.tableaux ?? [])
            .filter((t, i) => !(resultat?.metadonnees.lots ?? []).some((l) => l.tableau === i) && t.lignes.every((l) => !l.unite))
            .flatMap((t) => t.lignes).map((l) => ({ designation: nettoyerTexte(l.designation), quantite: l.quantite })),
        });
        id = m.id;
        setMarcheCree(m.id);
      }
      for (const [i, l] of lignes.entries()) {
        setCreation(`Enregistrement des lignes (${i + 1}/${lignes.length})…`);
        try {
          await ajouterLigne(id, {
            ...(l.articleId && f.utiliserMercuriale ? { mercurialeArticleId: Number(l.articleId) } : { designation: l.designation.trim() }),
            quantite: nombre(l.quantite), prixUnitaireHT: l.prix.trim() ? nombre(l.prix) : 0,
            ...(l.numero ? { numItem: l.numero } : {}), ...(l.unite ? { unite: l.unite } : {}),
            ...(l.chapitre ? { chapitre: l.chapitre } : {}), ...(l.sousChapitre ? { sousChapitre: l.sousChapitre } : {}),
          });
        } catch (err) {
          // Le marché existe déjà : on l'indique, les lignes restantes se complètent sur sa page
          setErreur(`Marché créé, mais la ligne ${i + 1} a été refusée : ${messageErreur(err)} Complétez les lignes sur la page du marché.`);
          return;
        }
      }
      navigate(`/marches/${id}`);
    } catch (err) {
      setErreur(`Création impossible : ${messageErreur(err)}`);
    } finally {
      setCreation(null);
    }
  }

  // Colonne mercuriale affichée seulement si elle sert : case cochée et mercuriale disponible pour l'épicentre
  const avecMercuriale = f.utiliserMercuriale && articles.length > 0;
  const nbColonnes = avecMercuriale ? 7 : 6;
  const sansPrix = lignes.filter((l) => !(nombre(l.prix) > 0)).length;
  const totalHT = lignes.reduce((s, l) => s + (nombre(l.quantite) || 0) * (nombre(l.prix) || 0), 0);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageBanner titre="Importer un DAO" description="PDF natif (téléchargé sur le site de la DGCMEF) ou DAO scanné (OCR, si le module est installé)"
        icone={<FileUp className="h-5 w-5" />} />
      {/* Import : un simple bouton « + » (le fichier peut aussi être glissé sur cette barre) ; l'historique s'affiche en bas */}
      <div
        onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={deposer}
        className={`flex flex-wrap items-center gap-3 rounded-xl border p-4 transition-colors ${survol ? 'border-tk-accent bg-[color-mix(in_srgb,var(--tk-accent)_10%,transparent)]' : 'border-tk-border bg-tk-card'}`}>
        <input ref={entree} type="file" accept="application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(e) => { void analyser(e.target.files?.[0]); e.target.value = ''; }} />
        <button type="button" disabled={analyse === 'encours'} onClick={() => entree.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
          {analyse === 'encours' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Importer un DAO
        </button>
        {analyse === 'encours' ? (
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm"><b>« {nomFichier} »</b> · {etape ? ETAPES[etape].libelle : 'Analyse du PDF…'}</p>
            {etape === 'ocr' && (
              <p className="text-xs text-tk-muted" aria-live="polite">
                {estimationOcr(pages, debutOcr ? (maintenant - debutOcr) / 1000 : 0).texte}
              </p>
            )}
            <div className="h-2 w-full overflow-hidden rounded-full bg-tk-panel" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progression)}>
              <div className="h-full rounded-full bg-tk-accent transition-[width] duration-200" style={{ width: `${progression}%` }} />
            </div>
          </div>
        ) : (
          <p className="min-w-0 flex-1 text-xs text-tk-muted">{analyse === 'faite' ? `« ${nomFichier} » analysé : vérifiez les données ci-dessous puis créez le marché.` : 'DAO Word (.docx) ou PDF natif : quelques secondes. DAO scanné : lu par OCR (module installé avec GESTION_MP.bat, option 3). Vous pouvez aussi glisser le fichier ici.'}</p>
        )}
      </div>

      <OptionImagesOcr valeur={lireImages} onChange={setLireImages} />

      {erreurAnalyse != null && <ErreurChargement erreur={erreurAnalyse} />}

      {resultat && analyse === 'faite' && (
        <form onSubmit={creer} className="space-y-6">
          {resultat.avertissements.length > 0 ? (
            <div className="rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 text-sm text-orange-700 dark:text-orange-300">
              <p className="mb-1 flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4" /> À compléter</p>
              <ul className="list-disc pl-5">{resultat.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Toutes les informations principales ont été trouvées. Vérifiez-les avant de créer le marché.</p>
          )}

          {resultat.tableaux.length === 0 && (
            <p className="flex items-center gap-2 rounded-lg border border-tk-border bg-tk-panel p-3 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 text-orange-500" /> Aucun tableau de quantités détecté dans ce DAO. Vous pouvez créer le marché et ajouter les lignes manuellement.
            </p>
          )}

          <ChampsProjet valeurs={projet} onChange={setProjet} className="bg-tk-card" />

          {/* Partie 3.1 du manuel : les champs longs occupent toute la largeur de la grille. */}
          <fieldset className="grid w-full grid-cols-1 gap-6 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-2">
            <legend className="px-1 font-semibold">Informations du marché</legend>
            <label className="text-sm text-tk-muted md:col-span-2">Titre (objet du marché)<input required className={`${champ} mt-1`} value={f.objetMarche} onChange={maj('objetMarche')} /></label>
            <label className="text-sm text-tk-muted">Numéro du DAO<input required className={`${champ} mt-1`} maxLength={100} value={f.numeroDao} onChange={maj('numeroDao')} /></label>
            <label className="text-sm text-tk-muted md:col-span-2">Autorité contractante<input required className={`${champ} mt-1`} maxLength={255} value={f.autoriteContractante} onChange={maj('autoriteContractante')} />
              {/* Partie 3.1 · Compteur : 255 caractères au plus */}
              <span className={`mt-1 block text-right text-xs ${f.autoriteContractante.length >= 240 ? 'text-orange-600 dark:text-orange-300' : 'text-tk-muted'}`}>{f.autoriteContractante.length}/255</span></label>
            <label className="text-sm text-tk-muted">Date limite de dépôt (facultatif)<input type="date" className={`${champ} mt-1`} value={f.dateLimite} onChange={maj('dateLimite')} /></label>
            <label className="text-sm text-tk-muted">Heure limite<input type="time" className={`${champ} mt-1`} value={f.heure} onChange={maj('heure')} /></label>
            <label className="text-sm text-tk-muted">Caution exigée (FCFA)<input required inputMode="numeric" className={`${champ} mt-1`} value={f.caution} onChange={maj('caution')} /></label>
            <label className="text-sm text-tk-muted">Épicentre d’exécution
              <select className={`${champ} mt-1`} value={f.epicentre} onChange={maj('epicentre')}>{EPICENTRES.map((ep) => <option key={ep}>{ep}</option>)}</select>
            </label>
            <label className="text-sm text-tk-muted md:col-span-2">Personne Responsable des Marchés (facultatif)<input className={`${champ} mt-1`} maxLength={255} value={f.nomPrm} onChange={maj('nomPrm')} /></label>
          </fieldset>

          {/* Partie 6 · Lot, enveloppe prévisionnelle, financement et choix des prix */}
          <ParametresLot lots={resultat.metadonnees.lots ?? []} lotChoisi={lotChoisi} onLot={(n) => choisirLot(resultat, n)}
            previsionnel={f.previsionnel} source={f.source} utiliserMercuriale={f.utiliserMercuriale} delai={f.delai}
            onChange={(c) => setF((x) => ({ ...x, ...c }))} />

          {/* Lignes du DQE, éditables */}
          <section className="w-full overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
            <div className="flex items-center justify-between p-4">
              <p className="font-semibold">Lignes extraites du DAO ({lignes.length})</p>
              <p className="text-xs text-tk-muted">Prix facultatifs ici : vous pourrez les saisir plus tard sur la page du marché{sansPrix ? ` (${sansPrix} sans prix)` : ''}.</p>
            </div>
            {f.utiliserMercuriale && articles.length === 0 && (
              <p className="mx-4 mb-3 rounded-lg border border-tk-border bg-tk-bg p-2 text-xs text-tk-muted">Aucune mercuriale importée pour {f.epicentre} : les prix ne seront pas contrôlés.</p>
            )}
            <table className="w-full text-left text-sm">
              <thead className="border-y border-tk-border text-tk-muted">
                <tr><th className="p-2">N°</th><th className="p-2">Désignation</th><th className="p-2">Unité</th><th className="p-2">Quantité</th>{avecMercuriale && <th className="p-2">Article mercuriale ({f.epicentre})</th>}<th className="p-2">Prix unit. HT</th><th className="p-2" /></tr>
              </thead>
              <tbody>
                {lignes.length === 0 && <tr><td colSpan={nbColonnes} className="p-4 text-tk-muted">Aucune ligne : ajoutez-les ci-dessous ou plus tard sur la page du marché.</td></tr>}
                {lignes.map((l, i) => (
                  <Fragment key={i}>
                  {/* Étape 2 · En-tête de chapitre (et sous-chapitre) comme dans le DAO */}
                  {l.chapitre && l.chapitre !== lignes[i - 1]?.chapitre && (
                    <tr className="bg-tk-bg"><td colSpan={nbColonnes} className="p-2 font-semibold uppercase">{l.chapitre}</td></tr>
                  )}
                  {l.sousChapitre && (l.sousChapitre !== lignes[i - 1]?.sousChapitre || l.chapitre !== lignes[i - 1]?.chapitre) && (
                    <tr><td colSpan={nbColonnes} className="p-2 pl-6 font-medium italic">{l.sousChapitre}</td></tr>
                  )}
                  <tr className="border-b border-tk-border last:border-0">
                    <td className="p-2 text-tk-muted">{l.numero ?? i + 1}</td>
                    <td className="min-w-56 p-2"><input className={cellule} value={l.designation} onChange={(e) => majLigne(i, 'designation', e.target.value)} /></td>
                    <td className="w-24 p-2"><input className={cellule} value={l.unite} onChange={(e) => majLigne(i, 'unite', e.target.value)} /></td>
                    <td className="w-24 p-2"><input inputMode="decimal" className={cellule} value={l.quantite} onChange={(e) => majLigne(i, 'quantite', e.target.value)} /></td>
                    {avecMercuriale && <td className="min-w-56 p-2">
                      <select disabled={!f.utiliserMercuriale} className={cellule} value={f.utiliserMercuriale ? l.articleId : ''} onChange={(e) => majLigne(i, 'articleId', e.target.value)}>
                        <option value="">{f.utiliserMercuriale ? 'Hors mercuriale (désignation du DAO)' : 'Prix libre'}</option>
                        {articles.map((a) => <option key={a.id} value={a.id}>{nettoyerTexte(a.codeArticle)} · {nettoyerTexte(a.designation)}</option>)}
                      </select>
                    </td>}
                    <td className="w-36 p-2"><input inputMode="decimal" placeholder="à saisir" className={`${cellule} ${l.prix ? '' : 'border-orange-500/60'}`} value={l.prix} onChange={(e) => majLigne(i, 'prix', e.target.value)} /></td>
                    <td className="p-2"><button type="button" title="Retirer la ligne" onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))} className="rounded-md p-1.5 text-tk-muted hover:text-red-500"><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot className="border-t border-tk-border">
                <tr>
                  <td colSpan={nbColonnes - 2} className="p-3">
                    <button type="button" onClick={() => setLignes((ls) => [...ls, { designation: '', unite: '', quantite: '1', prix: '', articleId: '' }])} className="inline-flex items-center gap-1.5 text-sm font-semibold text-tk-accent"><Plus className="h-4 w-4" /> Ajouter une ligne</button>
                  </td>
                  <td className="p-3 font-semibold" colSpan={2}>Total HT : {formaterMontant(totalHT)} FCFA</td>
                </tr>
              </tfoot>
            </table>
          </section>

          {erreur && (
            <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
              {erreur}
              {marcheCree !== null && <> <button type="button" onClick={() => navigate(`/marches/${marcheCree}`)} className="font-semibold underline">Ouvrir le marché</button></>}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!!creation}
              className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-5 py-2.5 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
              {creation ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} {creation ?? 'Créer le marché avec ces données'}
            </button>
            <button type="button" onClick={() => { setResultat(null); setAnalyse('attente'); setLignes([]); }} className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-4 py-2 text-sm hover:bg-tk-panel">
              <RotateCcw className="h-4 w-4" /> Recommencer
            </button>
          </div>
        </form>
      )}

      {/* Historique des DAO importés : chaque import ajoute une ligne (date, fichier, numéro, projet) */}
      <HistoriqueDaos version={versionHistorique}
        action={<button type="button" title="Importer un DAO" aria-label="Importer un DAO" disabled={analyse === 'encours'} onClick={() => entree.current?.click()}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-tk-accent text-white hover:bg-tk-accent-hover disabled:opacity-60"><Plus className="h-5 w-5" /></button>} />
    </div>
  );
}
