// Partie 25 · Tableau de bord (point d'arrivée après connexion)
import { AlertesDossiers } from '@frontend/features/dossier/AlertesDossiers';
import { useEffect, useState } from 'react';
import type { MarcheVue } from '@domain/entities';
import { nettoyerTexte } from '@domain/utils/texte';
import { DossiersAValider } from '@frontend/features/validation/ValidationProjet';
import { RappelFiche } from '@frontend/features/parametres/FicheEntreprisePage';
import { CreerProjetRapide, SuiviProjets } from '@frontend/features/dashboard/DashboardProjets';
import { getMarches, telechargerDossierComplet } from '@frontend/features/marches/marches.api';
import { ErreurChargement } from '@frontend/components/Erreurs/ErreurChargement';
import { Link } from 'react-router-dom';
import { LayoutDashboard, KeyRound, Loader2, Briefcase, Calculator, ShieldCheck, FileSignature, ArrowRight, PlusCircle, FolderDown, FolderOpen, FileUp } from 'lucide-react';
import { PageBanner } from '@frontend/components/Layout/PageBanner';
import { useAuth } from '@frontend/contexts/AuthContext';
import { getStatutLicence, type EtatLicence } from '@frontend/features/licence/licence.api';

const RACCOURCIS = [
  { vers: '/marches', titre: 'Soumissions', texte: 'Marchés, lignes d’offre et dossier', Icone: Briefcase },
  { vers: '/offres', titre: 'Contrôle Mercuriale', texte: 'Vos prix face aux plafonds officiels', Icone: Calculator },
  { vers: '/secop', titre: 'Dossier Administratif (SECOP)', texte: 'Attestations et dates de validité', Icone: ShieldCheck },
  { vers: '/lettres', titre: 'Lettre de soumission', texte: 'PDF en chiffres et en lettres', Icone: FileSignature },
];

const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/** Carte « Statut de la licence » : état réel lu sur le serveur. */
function CarteLicence() {
  const [etat, setEtat] = useState<EtatLicence | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { getStatutLicence().then(setEtat).catch((e) => setErreur(e.message)); }, []);

  return (
    <section className="w-full rounded-xl border border-tk-border bg-tk-card bg-tk-halo p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--tk-accent)_15%,transparent)] text-tk-accent">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-semibold">Statut de la licence</h3>
            {!etat && !erreur && <p className="mt-1 flex items-center gap-2 text-sm text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Vérification…</p>}
            {erreur && <p className="mt-1 text-sm text-red-600 dark:text-red-300">{erreur}</p>}
            {etat && (
              <>
                <span className={`mt-2 inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${etat.active
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'}`}>
                  {etat.active ? 'Licence Active' : 'Licence non activée'}
                </span>
                <p className="mt-2 text-sm text-tk-muted">
                  {etat.active
                    ? `${etat.client} · ${etat.expireLe ? `expire le ${dateFr(etat.expireLe)}` : 'licence perpétuelle'}`
                    : 'Les modules (marchés, pièces, mercuriale…) restent verrouillés tant que la licence n’est pas activée.'}
                </p>
                <p className="mt-1 font-mono text-xs text-tk-muted">Poste {etat.empreinte}</p>
              </>
            )}
          </div>
        </div>
        <Link to="/licence"
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 text-sm font-semibold text-white hover:bg-tk-accent-hover">
          <KeyRound className="h-4 w-4" /> Gérer ma licence
        </Link>
      </div>
    </section>
  );
}

/** Partie 10 du manuel (Checklist) · Les 3 derniers marchés, avec téléchargement rapide du dossier ZIP. */
function DerniersDossiers() {
  const [marches, setMarches] = useState<MarcheVue[] | null>(null);
  const [erreurChargement, setErreurChargement] = useState<unknown>(null);
  const [enCours, setEnCours] = useState<number | null>(null);
  const [messages, setMessages] = useState<Record<number, string>>({});

  useEffect(() => {
    getMarches()
      .then((liste) => setMarches([...liste].sort((a, b) => b.id - a.id).slice(0, 3)))
      .catch((e) => { setErreurChargement(e); setMarches([]); });
  }, []);

  async function zip(m: MarcheVue) {
    setEnCours(m.id);
    setMessages((x) => ({ ...x, [m.id]: '' }));
    try { await telechargerDossierComplet(m.id, m.numeroDao); }
    catch (e) { setMessages((x) => ({ ...x, [m.id]: (e as Error).message })); }
    finally { setEnCours(null); }
  }

  return (
    <section className="w-full rounded-xl border border-tk-border bg-tk-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-semibold"><FolderOpen className="h-5 w-5 text-tk-accent" /> Derniers dossiers</h3>
        <Link to="/marches" className="text-sm text-tk-accent hover:underline">Tous les marchés</Link>
      </div>
      {erreurChargement != null && <ErreurChargement erreur={erreurChargement} />}
      {marches === null && <p className="flex items-center gap-2 text-sm text-tk-muted"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>}
      {marches?.length === 0 && erreurChargement == null && <p className="text-sm text-tk-muted">Aucun marché pour l’instant.</p>}
      <ul className="divide-y divide-tk-border">
        {marches?.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <Link to={`/marches/${m.id}`} className="font-semibold hover:text-tk-accent">{nettoyerTexte(m.numeroDao)}</Link>
              {/* Partie 3.1 : nettoyer aussi les dossiers enregistrés avant la correction du parseur. */}
              <p className="truncate text-sm text-tk-muted">{nettoyerTexte(m.objetMarche)} · {nettoyerTexte(m.autoriteContractante)}</p>
              {messages[m.id] && <p className="text-xs text-red-600 dark:text-red-300">{messages[m.id]}</p>}
            </div>
            <button type="button" onClick={() => zip(m)} disabled={enCours === m.id}
              className="inline-flex items-center gap-1.5 rounded-lg border border-tk-border px-3 py-1.5 text-xs font-semibold hover:border-tk-accent hover:text-tk-accent disabled:opacity-60">
              {enCours === m.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderDown className="h-4 w-4" />} Télécharger le ZIP
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      {/* Partie 25 : centrer le bandeau sans modifier le composant partagé. */}
      <div className="mx-auto w-full text-center [&>div]:justify-center">
        <PageBanner titre={`Bienvenue${user?.nom ? `, ${user.nom}` : ''}`}
          description={user?.entrepriseNom ? `${user.entrepriseNom} · ${user.role === 'ADMIN' ? 'Administrateur' : 'Soumissionnaire'}` : 'Tableau de bord'}
          icone={<LayoutDashboard className="h-5 w-5" />} />
      </div>

      {/* Étape 1 · Dossiers incomplets à déposer bientôt */}
      <AlertesDossiers />

      {/* Lot 4 · Dossiers qui attendent ma validation */}
      <DossiersAValider />

      {/* Fiche entreprise · rappel tant qu'elle est incomplète */}
      <RappelFiche />

      {/* Tableau de bord · créer un projet en choisissant directement la procédure */}
      <CreerProjetRapide />

      <div className="flex flex-wrap justify-end gap-2">
        <Link to="/marches/importer"
          className="inline-flex items-center gap-2 rounded-lg border-2 border-tk-accent px-4 py-2 font-semibold text-tk-accent hover:bg-[color-mix(in_srgb,var(--tk-accent)_12%,transparent)]">
          <FileUp className="h-4 w-4" /> Importer un DAO
        </Link>
        <Link to="/marches/nouveau"
          className="inline-flex items-center gap-2 rounded-lg bg-tk-accent px-4 py-2 font-semibold text-white hover:bg-tk-accent-hover">
          <PlusCircle className="h-4 w-4" /> Nouveau marché
        </Link>
      </div>

      {/* Tableau de bord · statistiques par procédure et projets en cours (progression, échéance) */}
      <SuiviProjets />

      <CarteLicence />

      <DerniersDossiers />

      {/* Partie 25 : répartir les quatre raccourcis existants selon la largeur disponible. */}
      <div className="grid w-full grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {RACCOURCIS.map(({ vers, titre, texte, Icone }) => (
          <Link key={vers} to={vers}
            className="group flex w-full items-center gap-4 rounded-xl border border-tk-border bg-tk-card p-4 transition-colors hover:border-tk-accent">
            <Icone className="h-6 w-6 shrink-0 text-tk-accent" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{titre}</p>
              <p className="truncate text-sm text-tk-muted">{texte}</p>
            </div>
            <ArrowRight className="h-4 w-4 text-tk-muted transition-transform group-hover:translate-x-0.5 group-hover:text-tk-accent" />
          </Link>
        ))}
      </div>
    </div>
  );
}
