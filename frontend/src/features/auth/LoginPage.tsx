// Partie 22.4 / 24.2 — Connexion (carte deux colonnes)
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Loader2, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@frontend/contexts/AuthContext';
import { AuthCard, boutonAuth } from '@frontend/features/auth/AuthCard';
import { CadreChamp, saisieCadre } from '@frontend/components/Brand/Marque';

export function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const etat = location.state as { depuis?: string; inscrit?: string } | null;
  const [email, setEmail] = useState(etat?.inscrit ?? '');
  const [motDePasse, setMotDePasse] = useState('');
  const [visible, setVisible] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  if (isAuthenticated) return <Navigate to="/dashboard" replace />; // PrivateRoute renvoie au changement de mot de passe si besoin

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      // Connexion réelle (API JWT) puis arrivée sur le tableau de bord (ou la page demandée avant connexion)
      const doitChanger = await login(email, motDePasse);
      // Sécurité — mot de passe par défaut : changement obligatoire avant d'aller plus loin
      if (doitChanger) { navigate('/changer-mot-de-passe', { replace: true }); return; }
      navigate(etat?.depuis && !['/', '/login'].includes(etat.depuis) ? etat.depuis : '/dashboard', { replace: true });
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  return (
    <AuthCard titre="Connexion" sousTitre="Accédez à votre espace soumissionnaire">
      {etat?.inscrit && (
        <p className="mb-5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          Compte créé. Vous pouvez vous connecter.
        </p>
      )}
      <form onSubmit={soumettre} className="space-y-5">
        <CadreChamp libelle="Email *" icone={<Mail className="h-4 w-4" />}>
          <input type="email" required autoComplete="username" autoFocus={!etat?.inscrit} aria-label="Email"
            placeholder="nom@entreprise.bf" className={saisieCadre} value={email} onChange={(e) => setEmail(e.target.value)} />
        </CadreChamp>

        <CadreChamp libelle="Mot de passe *" icone={<Lock className="h-4 w-4" />}>
          <div className="flex items-center gap-2">
            <input type={visible ? 'text' : 'password'} required autoComplete="current-password" autoFocus={!!etat?.inscrit} aria-label="Mot de passe"
              className={saisieCadre} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
            <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              className="text-tk-muted hover:text-tk-accent">
              {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </CadreChamp>

        {erreur && <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-300">{erreur}</p>}

        <button type="submit" disabled={enCours} className={boutonAuth}>
          {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} Se connecter
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-tk-muted">
        Pas encore de compte ? <Link to="/register" className="font-semibold text-tk-accent hover:underline">Créer un compte</Link>
      </p>
    </AuthCard>
  );
}
