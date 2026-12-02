// Partie 19.3 · Détail d'un marché : saisie des lignes de l'offre avec contrôle mercuriale en temps réel
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { GroupementVue } from '@domain/entities';
import { getGroupement, supprimerGroupement, telechargerAccord } from '@frontend/features/groupements/groupements.api';
import { Briefcase, Loader2, Plus, Trash2, ArrowLeft, FileDown, FolderDown, Users, Calculator, PenLine, FlaskConical, ArrowRight } from 'lucide-react';
import type { ArticleMercuriale } from '@domain/entities';
import { lireJson } from '@frontend/lib/http';
import type { StatutAlerte } from '@domain/rules/mercuriale.rules';
import { formaterMontant } from '@domain/utils/nombreEnLettres';
import { TableauMaterielMarche } from '@frontend/features/references/TableauMaterielMarche';
import { ArchivesMarche } from '@frontend/features/dossiers/ArchivesMarche';
import { DossierFinal } from '@frontend/features/dossier/DossierFinal';
import { ConformiteDao } from '@frontend/features/dossier/ConformiteDao';
import { FormulairesEntreprise } from '@frontend/features/dossier/FormulairesEntreprise';
import { majParametresMarche } from '@frontend/features/marches/marches.api';
import { natureEffective, pieceExigee, type TypeProcedure } from '@domain/rules/procedure.rules';
import { FichesTechniques, PersonnelExige } from '@frontend/features/dossier/ControlesTechnique';
import { ValidationProjet } from '@frontend/features/validation/ValidationProjet';
import { DocumentsReference } from '@frontend/features/dossiers/DocumentsReference';
import { EtapesProjet } from '@frontend/features/offres/EtapesProjet';
import { ProjetMarche } from '@frontend/features/offres/ChampsProjet';
import { ChecklistDossier } from '@frontend/features/dossier/ChecklistDossier';
import { getChecklist } from '@frontend/features/dossier/checklist.api';
import { LigneDqeEdition } from '@frontend/features/offres/LigneDqeEdition';
import { BandeauPrix } from '@frontend/features/offres/BandeauPrix';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { AlerteStatut } from '@frontend/components/AlerteStatut';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { champsLettreManquants, getEntreprise } from '@frontend/features/parametres/entreprise.api';
import { uneLigne } from '@domain/utils/texte';
import {
  ajouterLigne, modifierLigne, telechargerOffrePdf, getMarche, supprimerLigne, telechargerDossierComplet, telechargerLettreSoumission, verifierLigne, type DetailMarche,
} from '@frontend/features/marches/marches.api';

const champ = 'w-full rounded-lg border bg-tk-panel px-3 py-2 text-tk-text outline-none transition-colors';
const fcfa = (n: number) => `${formaterMontant(n)} FCFA`;

// Couleur du champ prix et des pastilles selon le statut
const BORDURE: Record<StatutAlerte, string> = {
  CONFORME: 'border-emerald-500 ring-2 ring-emerald-500/20',
  OFFRE_BASSE: 'border-orange-500 ring-2 ring-orange-500/20',
  DEPASSEMENT: 'border-red-500 ring-2 ring-red-500/20',
  HORS_MERCURIALE: 'border-slate-400 ring-2 ring-slate-400/20',
};
const PASTILLE: Record<StatutAlerte, { classes: string; libelle: string }> = {
  CONFORME: { classes: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', libelle: 'Conforme' },
  OFFRE_BASSE: { classes: 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300', libelle: 'Offre basse' },
  DEPASSEMENT: { classes: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300', libelle: 'Dépassement' },
  HORS_MERCURIALE: { classes: 'border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-300', libelle: 'Hors mercuriale' },
};

const dateHeure = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Partie 13.3 · Valeur du sélecteur pour un article absent de la mercuriale */
const HORS = 'HORS';

export function MarcheDetailPage() {
  const id = Number(useParams().id);
  // Partie 6.3 · prix reporté depuis le simulateur de déboursé sec (?prix=)
  const [params, setParams] = useSearchParams();
  const [detail, setDetail] = useState<DetailMarche | null>(null);
  // Lot 6 · Compteur de changements des fiches et postes : recharge la checklist et les étapes
  const [controles, setControles] = useState(0);
  const [articles, setArticles] = useState<ArticleMercuriale[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  const [lettreEnCours, setLettreEnCours] = useState(false);
  const [zipEnCours, setZipEnCours] = useState(false);
  // Partie 5 du manuel · options de la lettre et champs entreprise encore vides
  const [validite, setValidite] = useState('90');
  const [lieu, setLieu] = useState('Ouagadougou');
  const [financementExterieur, setFinancementExterieur] = useState(false);
  const [manquants, setManquants] = useState<string[]>([]);
  // Partie 6 · Régime fiscal de l'entreprise pour la TVA du bandeau
  const [regime, setRegime] = useState('RNI');
  useEffect(() => { getEntreprise().then((e) => { setManquants(champsLettreManquants(e)); setRegime(e.regimeImposition ?? 'RNI'); }).catch(() => setManquants([])); }, []);

  // Formulaire d'ajout. Partie 13.3 · pré-remplissage depuis le comparateur (?article=, ?designation=, ?quantite=, ?prix=)
  // HORS : article absent de la mercuriale, saisi par sa désignation
  const recu = useRef({ article: params.get('article'), designation: params.get('designation') });
  const [articleId, setArticleId] = useState(recu.current.designation ? HORS : '');
  const [designation, setDesignation] = useState(recu.current.designation ?? '');
  const [quantite, setQuantite] = useState(params.get('quantite') ?? '1');
  const [prix, setPrix] = useState(params.get('prix') ?? '');
  // Partie 8 · groupement du marché (undefined = chargement, null = aucun)
  const [groupement, setGroupement] = useState<GroupementVue | null | undefined>(undefined);
  useEffect(() => { getGroupement(id).then(setGroupement).catch(() => setGroupement(null)); }, [id]);
  useEffect(() => { if ([...params.keys()].length) setParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Article reçu du comparateur : sélectionné dès que la mercuriale de l'épicentre du marché est chargée
  useEffect(() => {
    const code = recu.current.article;
    if (!code || !articles.length) return;
    const a = articles.find((x) => x.codeArticle === code);
    if (a) setArticleId(String(a.id));
    else setErreur(`L'article ${code} n'existe pas dans la mercuriale de l'épicentre de ce marché : choisissez-le dans la liste.`);
    recu.current.article = null;
  }, [articles]);
  const [verif, setVerif] = useState<{ statut: StatutAlerte; message?: string } | null>(null);
  const [verifEnCours, setVerifEnCours] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  // Partie 7 · Ligne du DQE en cours de modification
  const [edition, setEdition] = useState<number | null>(null);

  const recharger = useCallback(async () => setDetail(await getMarche(id)), [id]);

  useEffect(() => {
    recharger().catch(setErreurChargement);
  }, [recharger]);

  // Articles de la mercuriale qui guide ce dossier (sa version, sinon celle en vigueur de l'épicentre)
  useEffect(() => {
    if (!detail) return;
    fetch(`/api/marches/${detail.marche.id}/articles-mercuriale`).then((r) => lireJson<ArticleMercuriale[]>(r)).then(setArticles).catch((e) => setErreur((e as Error).message));
  }, [detail?.marche.id, detail?.marche.mercurialeVersionId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Contrôle en temps réel : 400 ms après la dernière frappe, requête précédente annulée
  useEffect(() => {
    const p = Number(prix.replace(/\s/g, '').replace(',', '.'));
    if (!articleId || !prix.trim() || !Number.isFinite(p)) { setVerif(null); return; }
    if (articleId === HORS) { setVerif({ statut: 'HORS_MERCURIALE', message: 'Article hors mercuriale : prix à justifier par une étude de marché.' }); return; }
    const ctrl = new AbortController();
    const minuteur = setTimeout(async () => {
      setVerifEnCours(true);
      try {
        const r = await verifierLigne(id, { mercurialeArticleId: Number(articleId), prixUnitaireHT: p }, ctrl.signal);
        setVerif({ statut: r.statut, message: r.message });
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setVerif(null);
      } finally {
        if (!ctrl.signal.aborted) setVerifEnCours(false);
      }
    }, 400);
    return () => { clearTimeout(minuteur); ctrl.abort(); };
  }, [id, articleId, prix]);

  const articleChoisi = articles.find((a) => String(a.id) === articleId);
  const totalHT = useMemo(() => detail?.lignes.reduce((s, l) => s + l.totalHT, 0) ?? 0, [detail]);
  const nbAlertes = detail?.lignes.filter((l) => l.alerteMercuriale !== 'CONFORME').length ?? 0;

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnregistrement(true);
    try {
      await ajouterLigne(id, {
        ...(articleId === HORS ? { designation: designation.trim() } : { mercurialeArticleId: Number(articleId) }),
        quantite: Number(quantite),
        prixUnitaireHT: Number(prix.replace(/\s/g, '').replace(',', '.')),
      });
      setPrix('');
      setQuantite('1');
      setDesignation('');
      if (articleId === HORS) setArticleId('');
      setVerif(null);
      await recharger();
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnregistrement(false);
    }
  }

  async function supprimer(ligneId: number) {
    try { await supprimerLigne(id, ligneId); await recharger(); } catch (err) { setErreur((err as Error).message); }
  }

  // Partie 5 · Téléchargement de la lettre de soumission du marché
  async function telechargerLettre() {
    setErreur(null);
    setLettreEnCours(true);
    try {
      await telechargerLettreSoumission(id, detail!.marche.numeroDao, {
        validiteJours: Number(validite) || 90, lieu, estFinancementExterieur: financementExterieur,
      });
    }
    catch (err) { setErreur((err as Error).message); }
    finally { setLettreEnCours(false); }
  }

  // Partie 10 du manuel (Checklist) · Dossier complet (enveloppes A, B, C)
  async function telechargerZip() {
    setErreur(null);
    // Étape 1 · Avertissement avant génération si des pièces manquent (la génération reste possible)
    try {
      const c = await getChecklist(id);
      if (!c.complet) {
        const manques = c.elements.filter((x) => x.statut === 'A_COMPLETER' || x.statut === 'EXPIREE').map((x) => `· ${x.libelle}`);
        if (!window.confirm(`Dossier complet à ${c.pourcentage} % : ${manques.length} pièce(s) à compléter.\n\n${manques.slice(0, 12).join('\n')}${manques.length > 12 ? '\n…' : ''}\n\nGénérer quand même ? La liste sera jointe (A_COMPLETER.txt).`)) return;
      }
    } catch { /* checklist indisponible : on génère sans avertissement */ }
    setZipEnCours(true);
    try {
      await telechargerDossierComplet(id, detail!.marche.numeroDao, {
        validiteJours: Number(validite) || 90, lieu, estFinancementExterieur: financementExterieur,
      });
    } catch (err) { setErreur((err as Error).message); }
    finally { setZipEnCours(false); }
  }

  if (!detail) {
    return erreurChargement != null
      ? <div className="mx-auto w-full max-w-6xl space-y-6"><ErreurChargement erreur={erreurChargement} /><Link to="/marches" className="text-sm text-tk-accent underline">Retour aux soumissions</Link></div>
      : <div className="mx-auto w-full max-w-6xl space-y-6"><p className="flex items-center gap-2 text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p></div>;
  }
  const m = detail.marche;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Link to="/marches" className="inline-flex items-center gap-1.5 text-sm text-tk-muted hover:text-tk-accent">
        <ArrowLeft className="h-4 w-4" /> Soumissions
      </Link>

      {/* En-tête du marché */}
      <PageBanner titre={uneLigne(m.objetMarche)} description={`${uneLigne(m.numeroDao)} · ${uneLigne(m.autoriteContractante)}`} icone={<Briefcase className="h-5 w-5" />} />
      {/* Projet · étapes guidées : projet, références du DAO, offre technique, offre financière, dépôt */}
      <EtapesProjet marche={m} lignes={detail.lignes} version={detail} cle={controles}
        onStatut={(s) => void majParametresMarche(m.id, { statutSoumission: s }).then((nm) => setDetail((x) => (x ? { ...x, marche: nm } : x))).catch((e) => setErreur((e as Error).message))} />
      {/* Dossier · documents de référence : son DAO et la mercuriale qui a guidé ses prix */}
      <DocumentsReference marcheId={id} onChange={() => { setControles((x) => x + 1); void getMarche(id).then(setDetail).catch(() => undefined); }} />
      {/* Conformité au DAO (juste après le DAO) : profil, formulaires à crochets, ordre des pièces, CV au modèle du DAO */}
      <ConformiteDao marcheId={id} />
      {/* Étape « Projet » · type de procédure et nature du marché : fixent les pièces exigées */}
      <div id="etape-projet" className="scroll-mt-4">
        <ProjetMarche marche={m} enregistrer={async (d) => { const nm = await majParametresMarche(m.id, d); setDetail((x) => (x ? { ...x, marche: nm } : x)); }} />
      </div>
      {/* Étape « Références du DAO » */}
      <div id="etape-references" className="scroll-mt-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ['Date limite de dépôt', m.dateLimiteDepot ? dateHeure(m.dateLimiteDepot) : 'Non renseignée'],
          ['Épicentre', m.epicentreExecution],
          ['Caution exigée', fcfa(m.montantCautionExige)],
          ['Total offre HT', fcfa(totalHT)],
        ].map(([libelle, valeur]) => (
          <div key={libelle} className="rounded-xl border border-tk-border bg-tk-card p-4">
            <p className="text-xs text-tk-muted">{libelle}</p>
            <p className="mt-1 font-semibold">{valeur}</p>
          </div>
        ))}
      </div>
      </div>
      {/* Étape « Offre technique » · complétude du dossier : statut de chaque pièce, mis à jour avec les données du marché */}
      <div id="etape-technique" className="scroll-mt-4">
        <ChecklistDossier marcheId={id} version={detail} cle={controles} />
      </div>
      {/* Lot 6 · Contrôles de l'offre technique : fiches techniques par fourniture (si exigées) et personnel exigé */}
      <div className="grid w-full grid-cols-1 gap-6 xl:grid-cols-2">
        {pieceExigee('FICHES_TECHNIQUES', { procedure: (m.typeProcedure as TypeProcedure | null) ?? null, nature: natureEffective(m.natureMarche, m.objetMarche), groupement: false })
          ? <FichesTechniques marcheId={id} onMaj={() => setControles((x) => x + 1)} onErreur={setErreur} /> : null}
        <PersonnelExige marcheId={id} onMaj={() => setControles((x) => x + 1)} onErreur={setErreur} />
      </div>
      {/* Étape « Offre financière » · paramètres de prix, puis lignes du devis */}
      <div id="etape-financiere" className="scroll-mt-4 space-y-3">
        {/* Lot 7 · Laboratoire de prix : du prix d'achat au prix de vente, reporté dans le devis */}
        <Link to={`/marches/${id}/prix`} className="flex w-full items-center gap-3 rounded-xl border-2 border-tk-accent bg-[color-mix(in_srgb,var(--tk-accent)_8%,transparent)] p-4 hover:bg-[color-mix(in_srgb,var(--tk-accent)_14%,transparent)]">
          <FlaskConical className="h-6 w-6 shrink-0 text-tk-accent" />
          <span className="flex-1"><span className="block font-semibold">Laboratoire de prix</span>
            <span className="block text-sm text-tk-muted">Prix d’achat, transport, douane et taxes, prix de revient, marge : le prix retenu part automatiquement dans le BPU et le devis.</span></span>
          <ArrowRight className="h-5 w-5 text-tk-accent" />
        </Link>
        <BandeauPrix marche={m} totauxLignesHT={detail.lignes.map((l) => l.totalHT)} regimeImposition={regime} financementExterieur={financementExterieur}
          onMaj={(nm) => setDetail((d) => (d ? { ...d, marche: nm } : d))} />
      </div>

      {/* Partie 8 · Groupement d'entreprises */}
      <section className="flex w-full flex-wrap items-center gap-4 rounded-xl border border-tk-border bg-tk-card p-5">
        <Users className="h-6 w-6 shrink-0 text-tk-accent" />
        <div className="min-w-56 flex-1">
          <p className="font-semibold">Groupement</p>
          {groupement === undefined && <p className="text-sm text-tk-muted">Chargement…</p>}
          {groupement === null && <p className="text-sm text-tk-muted">Aucun groupement : vous soumissionnez seul.</p>}
          {groupement && (
            <p className="text-sm text-tk-muted">
              <span className="mr-2 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Groupement actif</span>
              {groupement.type === 'SOLIDAIRE' ? 'Solidaire' : 'Conjoint'} · {groupement.membres.map((x) => `${x.raisonSociale} ${formaterMontant(x.partTravaux)} %`).join(' · ')}
              {' · '}CA cumulé {fcfa(groupement.capacites.chiffreAffairesMoyen)}
            </p>
          )}
        </div>
        {groupement === null && (
          <Link to={`/marches/${id}/groupement/nouveau`} className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white hover:bg-tk-accent-hover">
            <Users className="h-4 w-4" /> Créer un groupement
          </Link>
        )}
        {groupement && (
          <div className="ml-auto flex w-full flex-wrap justify-end gap-2 md:w-auto">
            <button type="button" onClick={() => telechargerAccord(groupement.id, detail.marche.numeroDao).catch((e) => setErreur(e.message))}
              className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-3 py-2 text-sm hover:border-tk-accent hover:text-tk-accent">
              <FileDown className="h-4 w-4" /> Accord de groupement (PDF)
            </button>
            <button type="button" onClick={async () => { if (window.confirm('Supprimer le groupement de ce marché ?')) { await supprimerGroupement(id).catch((e) => setErreur(e.message)); setGroupement(null); } }}
              className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-3 py-2 text-sm text-tk-muted hover:text-red-500">
              <Trash2 className="h-4 w-4" /> Supprimer
            </button>
          </div>
        )}
      </section>

      {/* Partie 5 du manuel · Lettre de soumission */}
      <section className="grid w-full grid-cols-1 gap-6 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-2">
        <div className="min-w-0 md:col-span-2">
          <p className="font-semibold">Lettre de soumission et dossier complet</p>
          {manquants.length > 0 ? (
            <p className="mt-1 text-sm text-orange-600 dark:text-orange-300">
              À compléter dans <Link to="/parametres/entreprise" className="font-semibold underline">Fiche de l’entreprise</Link> : {manquants.join(', ')} (sinon « · » dans la lettre).
            </p>
          ) : <p className="mt-1 text-sm text-tk-muted">Modèle de la Partie 5 du manuel, montants issus des lignes ci-dessous.</p>}
        </div>
        <label className="text-sm text-tk-muted">Validité (jours)
          <input type="number" min={1} className="mt-1 block w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent" value={validite} onChange={(e) => setValidite(e.target.value)} />
        </label>
        <label className="text-sm text-tk-muted">Fait à
          <input className="mt-1 block w-full rounded-lg border border-tk-border bg-tk-panel px-3 py-2 text-tk-text outline-none focus:border-tk-accent" value={lieu} onChange={(e) => setLieu(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm text-tk-muted md:col-span-2">
          <input type="checkbox" checked={financementExterieur} onChange={(e) => setFinancementExterieur(e.target.checked)} /> Financement extérieur
        </label>
        {/* Boutons côte à côte : lettre seule / dossier complet */}
        <div className="flex w-full flex-wrap justify-end gap-2 md:col-span-2">
          {/* Partie 5 · Formulaire complet de la lettre, avec aperçu en temps réel */}
          <Link to={`/marches/${id}/lettre`}
            className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-4 py-2 text-sm font-semibold hover:bg-tk-panel hover:text-tk-accent">
            <PenLine className="h-4 w-4" /> Modifier la lettre
          </Link>
          <button type="button" onClick={telechargerLettre} disabled={lettreEnCours || detail.lignes.length === 0}
            title={detail.lignes.length === 0 ? 'Ajoutez au moins une ligne à l’offre' : undefined}
            className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white hover:bg-tk-accent-hover disabled:cursor-not-allowed disabled:opacity-60">
            {lettreEnCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />} Lettre de Soumission
          </button>
          <button type="button" onClick={telechargerZip} disabled={zipEnCours || detail.lignes.length === 0}
            title={detail.lignes.length === 0 ? 'Ajoutez au moins une ligne à l’offre' : 'Enveloppes A, B, C · lettre, checklist, BPU, DQE'}
            className="inline-flex items-center gap-2 rounded-lg border-2 border-tk-accent bg-[color-mix(in_srgb,var(--tk-accent)_12%,transparent)] px-4 py-2 text-sm font-semibold text-tk-accent hover:bg-[color-mix(in_srgb,var(--tk-accent)_22%,transparent)] disabled:cursor-not-allowed disabled:opacity-60">
            {zipEnCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderDown className="h-4 w-4" />} Télécharger le Dossier Complet (ZIP)
          </button>
          {/* Étape 2 · DQE (chapitres, sous-totaux, arrêté en lettres) et BPU (prix en lettres) au format des dossiers réels */}
          {(['dqe', 'bpu'] as const).map((t) => (
            <button key={t} type="button" disabled={detail.lignes.length === 0}
              onClick={() => telechargerOffrePdf(id, t, m.numeroDao, { lieu, estFinancementExterieur: financementExterieur }).catch((err) => setErreur((err as Error).message))}
              className="inline-flex items-center gap-2 rounded-lg border border-tk-border px-4 py-2 text-sm font-semibold hover:bg-tk-panel hover:text-tk-accent disabled:opacity-60">
              <FileDown className="h-4 w-4" /> {t === 'dqe' ? 'Devis (DQE) PDF' : 'Bordereau (BPU) PDF'}
            </button>
          ))}
        </div>
        {erreur && <p className="w-full text-sm text-red-600 dark:text-red-300 md:col-span-2">{erreur}</p>}
      </section>

      {/* Tableau des lignes */}
      <div className="w-full overflow-x-auto rounded-xl border border-tk-border bg-tk-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-tk-border text-tk-muted">
            <tr>
              <th className="p-3">N°</th><th className="p-3">Article</th><th className="p-3 text-right">Quantité</th>
              <th className="p-3 text-right">Prix unit. HT</th><th className="p-3 text-right">Total HT</th><th className="p-3">Alerte</th><th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {detail.lignes.length === 0 && <tr><td colSpan={7} className="p-4 text-tk-muted">Aucune ligne. Ajoutez la première ci-dessous.</td></tr>}
            {detail.lignes.map((l, i) => (
              <Fragment key={l.id}>
              {/* Étape 2 · Titre de chapitre / sous-chapitre quand il change */}
              {l.chapitre && l.chapitre !== detail.lignes[i - 1]?.chapitre && <tr className="bg-tk-panel"><td colSpan={7} className="px-3 py-1.5 text-xs font-bold uppercase">{l.chapitre}</td></tr>}
              {l.sousChapitre && (l.sousChapitre !== detail.lignes[i - 1]?.sousChapitre || l.chapitre !== detail.lignes[i - 1]?.chapitre) && <tr><td colSpan={7} className="px-3 py-1 text-xs font-semibold">{l.sousChapitre}</td></tr>}
              {edition === l.id ? (
              <LigneDqeEdition key={l.id} ligne={l} onAnnuler={() => setEdition(null)}
                onValider={async (d) => { try { await modifierLigne(id, l.id, d); setEdition(null); await recharger(); } catch (err) { setErreur((err as Error).message); } }} />
            ) : (
              <tr key={l.id} className="border-b border-tk-border last:border-0">
                <td className="p-3 text-tk-muted">{l.numItem}</td>
                <td className="p-3">{uneLigne(l.designation)}{l.codeArticle && <span className="ml-2 text-xs text-tk-muted">({l.codeArticle})</span>}</td>
                <td className="whitespace-nowrap p-3 text-right">{l.quantite.toLocaleString('fr-FR')} {l.unite ?? ''}</td>
                <td className="whitespace-nowrap p-3 text-right">{fcfa(l.prixUnitaireHT)}</td>
                <td className="whitespace-nowrap p-3 text-right font-semibold">{fcfa(l.totalHT)}</td>
                <td className="p-3">
                  {/* Partie 6 · Prix libres : aucune alerte mercuriale */}
                  {m.utiliserMercuriale ? (
                    <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${PASTILLE[l.alerteMercuriale].classes}`}>
                      {PASTILLE[l.alerteMercuriale].libelle}
                    </span>
                  ) : <span className="whitespace-nowrap rounded-full border border-slate-500/40 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">Prix libre</span>}
                </td>
                <td className="whitespace-nowrap p-3 text-right">
                  {/* Partie 7 · Modifier la ligne sur place */}
                  <button type="button" onClick={() => setEdition(l.id)} title="Modifier la ligne"
                    className="rounded-md p-1.5 text-tk-muted hover:bg-tk-panel hover:text-tk-accent"><PenLine className="h-4 w-4" /></button>
                  <button type="button" onClick={() => supprimer(l.id)} title="Supprimer la ligne"
                    className="rounded-md p-1.5 text-tk-muted hover:bg-tk-panel hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            )}
              </Fragment>
            ))}
          </tbody>
          {detail.lignes.length > 0 && (
            <tfoot className="border-t border-tk-border">
              <tr>
                <td colSpan={4} className="p-3 text-right text-tk-muted">
                  Total HT{nbAlertes > 0 && <span className="ml-2 text-orange-600 dark:text-orange-300">· {nbAlertes} ligne(s) à revoir</span>}
                </td>
                <td className="whitespace-nowrap p-3 text-right font-bold">{fcfa(totalHT)}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Formulaire d'ajout */}
      <form onSubmit={enregistrer} className="grid w-full grid-cols-1 gap-6 rounded-xl border border-tk-border bg-tk-card p-5 md:grid-cols-2">
        <p className="font-semibold md:col-span-2">Ajouter une ligne</p>
        <label className="text-sm text-tk-muted md:col-span-2">Article ({m.epicentreExecution})
          <select required className={`${champ} mt-1 border-tk-border focus:border-tk-accent`} value={articleId} onChange={(e) => setArticleId(e.target.value)}>
            <option value="">{articles.length ? 'Choisir un article…' : 'Aucun article pour cet épicentre'}</option>
            {articles.map((a) => <option key={a.id} value={a.id}>{a.codeArticle} · {a.designation}</option>)}
            <option value={HORS}>Hors mercuriale (désignation libre)</option>
          </select>
        </label>
        {articleId === HORS && (
          <label className="text-sm text-tk-muted md:col-span-2">Désignation de l’article
            <input required className={`${champ} mt-1 border-tk-border focus:border-tk-accent`} value={designation} onChange={(e) => setDesignation(e.target.value)} />
          </label>
        )}
        <label className="text-sm text-tk-muted">Quantité
          <input required type="number" min="0.01" step="any" className={`${champ} mt-1 border-tk-border focus:border-tk-accent`} value={quantite} onChange={(e) => setQuantite(e.target.value)} />
        </label>
        <label className="text-sm text-tk-muted">Prix unitaire HT (FCFA)
          <div className="relative mt-1">
            <input required inputMode="decimal" className={`${champ} pr-9 ${verif ? BORDURE[verif.statut] : 'border-tk-border focus:border-tk-accent'}`}
              placeholder={articleChoisi ? `Moyen : ${formaterMontant(articleChoisi.prixMoyen)}` : ''} value={prix} onChange={(e) => setPrix(e.target.value)} />
            {verifEnCours && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-tk-muted" />}
          </div>
        </label>

        <p className="text-xs text-tk-muted md:col-span-2">
          Besoin de calculer un prix à partir de vos coûts ?{' '}
          <Link to={`/simulateur-debourse?marche=${id}`} className="inline-flex items-center gap-1 font-semibold text-tk-accent hover:underline"><Calculator className="h-3.5 w-3.5" /> Simulateur de déboursé sec</Link>
        </p>
        {articleChoisi && (
          <p className="text-xs text-tk-muted md:col-span-2">
            Mercuriale {articleChoisi.anneeVersion} ({articleChoisi.unite}) : min {fcfa(articleChoisi.prixMinimum)} · moyen {fcfa(articleChoisi.prixMoyen)} · max {fcfa(articleChoisi.prixMaximum)}
          </p>
        )}
        {verif && <div className="md:col-span-2"><AlerteStatut statut={verif.statut} message={verif.message} /></div>}
        {erreur && <p className="text-sm text-red-600 dark:text-red-300 md:col-span-2">{erreur}</p>}

        <div className="md:col-span-2">
          <button type="submit" disabled={enregistrement || !articleId || (articleId === HORS && !designation.trim())}
            className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-5 py-2 font-semibold text-white hover:bg-tk-accent-hover disabled:opacity-60">
            {enregistrement ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Enregistrer la ligne
          </button>
        </div>
      </form>
      {/* Archives · Enregistrer le dossier monté avec tous ses éléments (DAO, offres, mercuriale, pièces, données) */}
      <ArchivesMarche marcheId={id} daoNomOrigine={m.daoNomOrigine} lieu={lieu} onErreur={setErreur} />
      {/* Étape 4 · Dossier final assemblé (ORIGINAL et COPIE) */}
      {/* Lot 4 · Validation du dossier (2 ou 3 niveaux) avant le dossier final */}
      <div id="validation" className="scroll-mt-4"><ValidationProjet marcheId={id} /></div>
      <DossierFinal marcheId={id} lieu={lieu} onErreur={setErreur} sansOffreFinanciere={m.typeProcedure === 'AMI'} />
      {/* Étape 3 · Formulaires de l'entreprise sur papier en-tête */}
      <FormulairesEntreprise marcheId={id} onErreur={setErreur} />
      {/* Partie 10 · Matériel exigé par le DAO, rempli avec le parc de l'entreprise */}
      <TableauMaterielMarche marcheId={id} />
    </div>
  );
}
