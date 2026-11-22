// Partie 20.5 — Barre supérieure : titre de page, bascule de thème, menu utilisateur
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Building2, KeyRound } from 'lucide-react';
import { ThemeToggle } from '@frontend/components/Layout/ThemeToggle';
import { useAuth } from '@frontend/contexts/AuthContext';

function initiales(nom: string): string {
  return nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]!.toUpperCase()).join('') || '?';
}

export function TopBar({ titre }: { titre: string }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [ouvert, setOuvert] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const nom = user?.nom || user?.email || 'Utilisateur';

  // Fermeture du menu au clic extérieur
  useEffect(() => {
    const fermer = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setOuvert(false); };
    document.addEventListener('mousedown', fermer);
    return () => document.removeEventListener('mousedown', fermer);
  }, []);

  function deconnecter() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-tk-border bg-[color-mix(in_srgb,var(--tk-bg-panel)_85%,transparent)] px-4 backdrop-blur sm:px-6">
      <h1 className="truncate text-lg font-semibold">{titre}</h1>
      <div className="flex items-center gap-3">
        <ThemeToggle />
        <div ref={menu} className="relative">
          <button type="button" onClick={() => setOuvert((o) => !o)} aria-haspopup="menu" aria-expanded={ouvert}
            className="flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-2 hover:bg-tk-card">
            <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-tk-accent text-sm font-semibold text-white">{initiales(nom)}</span>
            <span className="hidden max-w-40 truncate text-sm sm:inline">{nom}</span>
            <ChevronDown className="h-4 w-4 text-tk-muted" />
          </button>
          {ouvert && (
            <div role="menu" className="absolute right-0 mt-2 w-64 overflow-hidden rounded-xl border border-tk-border bg-tk-card shadow-2xl">
              <div className="border-b border-tk-border p-3">
                <p className="truncate font-semibold">{nom}</p>
                <p className="truncate text-xs text-tk-muted">{user?.email}</p>
                {user?.entrepriseNom && (
                  <p className="mt-2 flex items-center gap-1.5 truncate text-xs text-tk-muted"><Building2 className="h-3.5 w-3.5" /> {user.entrepriseNom}</p>
                )}
                <span className="mt-2 inline-block rounded-full border border-tk-border px-2 py-0.5 text-[10px] font-semibold text-tk-accent">
                  {user?.role === 'ADMIN' ? 'Administrateur' : 'Soumissionnaire'}
                </span>
              </div>
              <button type="button" role="menuitem" onClick={() => { setOuvert(false); navigate('/changer-mot-de-passe'); }}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-tk-panel hover:text-tk-accent">
                <KeyRound className="h-4 w-4" /> Changer le mot de passe
              </button>
              <button type="button" role="menuitem" onClick={deconnecter}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-tk-panel hover:text-red-500">
                <LogOut className="h-4 w-4" /> Déconnexion
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
