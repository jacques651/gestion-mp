// Partie 25 — Page /licence (protégée) : charge l'état puis affiche l'écran d'activation
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { getStatutLicence, type EtatLicence } from '@frontend/features/licence/licence.api';
import { LicenceActivationPage } from '@frontend/features/licence/LicenceActivationPage';

export function LicencePage() {
  const navigate = useNavigate();
  const [etat, setEtat] = useState<EtatLicence | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    getStatutLicence().then(setEtat).catch((e) => setErreur(e.message));
  }, []);

  if (erreur) return <div className="flex min-h-screen items-center justify-center bg-tk-dark p-6 text-center text-red-300">Serveur injoignable : {erreur}</div>;
  if (!etat) return <div className="flex min-h-screen items-center justify-center bg-tk-dark text-tk-muted"><Loader2 className="h-6 w-6 animate-spin" /></div>;

  // Après activation réussie : retour au tableau de bord
  return <LicenceActivationPage etat={etat} onActivee={() => navigate('/dashboard', { replace: true })} onRetour={() => navigate('/dashboard')} />;
}
