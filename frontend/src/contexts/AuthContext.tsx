// Partie 22.4 — Contexte de session (utilisateur connecté, connexion, déconnexion)
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  definirSurSessionExpiree, enregistrerJeton, getMe, lireJeton, login as apiLogin, type UtilisateurConnecte,
} from '@frontend/features/auth/auth.api';

interface AuthValeur {
  user: UtilisateurConnecte | null;
  isAuthenticated: boolean;
  chargement: boolean;
  /** Renvoie true si le mot de passe doit être changé avant tout accès (Sécurité). */
  login: (email: string, motDePasse: string) => Promise<boolean>;
  logout: () => void;
  /** Recharge le profil (après un changement de mot de passe, par exemple). */
  rafraichir: () => Promise<void>;
}

const AuthContext = createContext<AuthValeur | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UtilisateurConnecte | null>(null);
  const [chargement, setChargement] = useState(true);

  const logout = useCallback(() => {
    enregistrerJeton(null);
    setUser(null);
  }, []);

  // Restauration de la session au chargement
  useEffect(() => {
    definirSurSessionExpiree(logout);
    if (!lireJeton()) { setChargement(false); return; }
    getMe().then(setUser).catch(logout).finally(() => setChargement(false));
  }, [logout]);

  const login = useCallback(async (email: string, motDePasse: string) => {
    const { token, utilisateur, mustChangePassword } = await apiLogin(email, motDePasse);
    enregistrerJeton(token);
    setUser(utilisateur);
    return mustChangePassword;
  }, []);

  const rafraichir = useCallback(async () => { setUser(await getMe()); }, []);

  const valeur = useMemo(() => ({ user, isAuthenticated: !!user, chargement, login, logout, rafraichir }), [user, chargement, login, logout, rafraichir]);
  return <AuthContext.Provider value={valeur}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValeur {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
}
