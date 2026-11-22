// Partie 22.4 — Redirige vers /login si l'utilisateur n'est pas connecté
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@frontend/contexts/AuthContext';

export function PrivateRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, chargement, user } = useAuth();
  const location = useLocation();
  if (chargement) {
    return <div className="flex min-h-screen items-center justify-center bg-tk-dark text-tk-muted"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ depuis: location.pathname }} />;
  // Sécurité — mot de passe par défaut : aucune autre page tant qu'il n'est pas changé
  if (user?.doitChangerMotDePasse && location.pathname !== '/changer-mot-de-passe') {
    return <Navigate to="/changer-mot-de-passe" replace />;
  }
  return <>{children}</>;
}
