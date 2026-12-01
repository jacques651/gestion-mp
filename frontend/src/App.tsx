// Partie 20.5 / 25 · Routes de l'application
// Flux : / → /login → (connexion) → /dashboard ; la licence se gère sur /licence, après connexion.
import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '@frontend/components/Layout/Sidebar';
import { TopBar } from '@frontend/components/Layout/TopBar';
import { PrivateRoute } from '@frontend/components/Auth/PrivateRoute';
import { LoginPage } from '@frontend/features/auth/LoginPage';
import { RegisterPage } from '@frontend/features/auth/RegisterPage';
import { DashboardPage } from '@frontend/features/dashboard/DashboardPage';
import { LicencePage } from '@frontend/features/licence/LicencePage';
import { LigneOffreForm } from '@frontend/features/offres/LigneOffreForm';
import { MercurialePage } from '@frontend/features/mercuriale/MercurialePage';
import { ComparateurPrixPage } from '@frontend/features/comparateur/ComparateurPrixPage';
import { DonneesRequisesPage } from '@frontend/features/donnees/DonneesRequisesPage';
import { ExpertsPage } from '@frontend/features/experts/ExpertsPage';
import { PageDeGardePage } from '@frontend/features/page-garde/PageDeGardePage';
import { DossiersPage } from '@frontend/features/dossiers/DossiersPage';
import { LettresPage } from '@frontend/features/lettres/LettresPage';
import { LettreMarchePage } from '@frontend/features/lettres/LettreMarchePage';
import { PiecesSecopPage } from '@frontend/features/secop/PiecesSecopPage';
import { MarchesPage } from '@frontend/features/marches/MarchesPage';
import { MarchesSimilairesPage } from '@frontend/features/references/MarchesSimilairesPage';
import { MaterielPage } from '@frontend/features/references/MaterielPage';
import { EquipeValidationPage } from '@frontend/features/validation/EquipeValidationPage';
import { FichiersImportesPage } from '@frontend/features/dossiers/FichiersImportesPage';
import { FicheEntreprisePage, verifierFicheAOuverture } from '@frontend/features/parametres/FicheEntreprisePage';
import { LaboratoirePrixPage } from '@frontend/features/offres/LaboratoirePrixPage';
import { NouveauProjetPage } from '@frontend/features/offres/NouveauProjetPage';
import { CreateMarchePage } from '@frontend/features/offres/CreateMarchePage';
import { ImportDaoPage } from '@frontend/features/offres/ImportDaoPage';
import { MarcheDetailPage } from '@frontend/features/offres/MarcheDetailPage';
import { EntreprisePage } from '@frontend/features/parametres/EntreprisePage';
import { SimulateurDeboursePage } from '@frontend/features/soumission/SimulateurDeboursePage';
import { CreateGroupementPage } from '@frontend/features/groupements/CreateGroupementPage';
import { MotDePassePage } from '@frontend/features/auth/MotDePassePage';

const TITRES: Record<string, string> = {
  '/dashboard': 'Tableau de bord',
  '/offres': 'Contrôle Mercuriale',
  '/mercuriale': 'Mercuriale',
  '/comparateur-prix': 'Comparateur de prix',
  '/donnees-requises': 'Données requises',
  '/experts': 'Experts (CV)',
  '/page-de-garde': 'Page de garde',
  '/dossiers': 'Dossiers',
  '/lettres': 'Lettre de Soumission',
  '/secop': 'Dossier Administratif (SECOP)',
  '/marches': 'Soumissions',
  '/marches-similaires': 'Marchés similaires',
  '/materiel': 'Matériel',
  '/marches/nouveau': 'Nouveau marché',
  '/projets/nouveau': 'Créer un nouveau projet',
  '/bienvenue': 'Fiche de l’entreprise',
  '/fichiers-importes': 'Fichiers importés',
  '/parametres/validation': 'Équipe et validation',
  '/marches/importer': 'Importer un DAO',
  '/parametres/entreprise': 'Mon entreprise',
  '/simulateur-debourse': 'Simulateur de déboursé sec',
  '/changer-mot-de-passe': 'Mot de passe',
};

/** Mise en page de l'application connectée (menu latéral + barre supérieure). */
function Coquille() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // Fiche entreprise · à l'ouverture, assistant proposé tant que la fiche est incomplète
  useEffect(() => { void verifierFicheAOuverture(pathname).then((c) => { if (c) navigate(c); }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Partie 20.5 · Menu en colonne à partir de 900 px, bandeau au-dessus en dessous
  return (
    <div className="flex min-h-screen flex-col bg-tk-dark min-[900px]:flex-row">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar titre={TITRES[pathname] ?? (pathname.endsWith('/groupement/nouveau') ? 'Groupement d’entreprises' : pathname.endsWith('/lettre') ? 'Lettre de soumission' : pathname.endsWith('/prix') ? 'Laboratoire de prix' : pathname.startsWith('/marches/') ? 'Détail du marché' : 'GESTION_MP')} />
        <main className="flex-1 p-4 sm:p-6">
          <Routes>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/offres" element={<div className="max-w-4xl"><LigneOffreForm /></div>} />
            <Route path="/mercuriale" element={<MercurialePage />} />
            <Route path="/comparateur-prix" element={<ComparateurPrixPage />} />
            <Route path="/donnees-requises" element={<DonneesRequisesPage />} />
            <Route path="/experts" element={<ExpertsPage />} />
            <Route path="/page-de-garde" element={<PageDeGardePage />} />
            <Route path="/dossiers" element={<DossiersPage />} />
            <Route path="/lettres" element={<LettresPage />} />
            <Route path="/secop" element={<PiecesSecopPage />} />
            <Route path="/marches" element={<MarchesPage />} />
            {/* Partie 8 et 10 · Références de l'entreprise */}
            <Route path="/marches-similaires" element={<MarchesSimilairesPage />} />
            <Route path="/materiel" element={<MaterielPage />} />
            <Route path="/marches/nouveau" element={<CreateMarchePage />} />
            <Route path="/projets/nouveau" element={<NouveauProjetPage />} />
            <Route path="/bienvenue" element={<FicheEntreprisePage />} />
            <Route path="/fichiers-importes" element={<FichiersImportesPage />} />
            <Route path="/parametres/validation" element={<EquipeValidationPage />} />
            <Route path="/marches/importer" element={<ImportDaoPage />} />
            <Route path="/marches/:id" element={<MarcheDetailPage />} />
            <Route path="/marches/:id/lettre" element={<LettreMarchePage />} />
            <Route path="/marches/:id/prix" element={<LaboratoirePrixPage />} />
            <Route path="/marches/:id/groupement/nouveau" element={<CreateGroupementPage />} />
            <Route path="/simulateur-debourse" element={<SimulateurDeboursePage />} />
            <Route path="/parametres/entreprise" element={<EntreprisePage />} />
            <Route path="/changer-mot-de-passe" element={<MotDePassePage />} />
            <Route path="/compte/mot-de-passe" element={<Navigate to="/changer-mot-de-passe" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      {/* Point d'entrée : la connexion (qui renvoie vers /dashboard si déjà connecté) */}
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      {/* Écran de licence plein écran, réservé aux utilisateurs connectés */}
      <Route path="/licence" element={<PrivateRoute><LicencePage /></PrivateRoute>} />
      <Route path="/*" element={<PrivateRoute><Coquille /></PrivateRoute>} />
    </Routes>
  );
}
