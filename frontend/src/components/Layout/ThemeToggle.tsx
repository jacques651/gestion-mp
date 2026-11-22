// Partie 20.5 — Bascule thème clair / sombre (attribut data-theme sur <html>, mémorisé dans localStorage)
import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

type Theme = 'light' | 'dark';
const CLE = 'tk-theme';

function lireTheme(): Theme {
  try {
    return localStorage.getItem(CLE) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark'; // stockage indisponible (navigation privée, etc.)
  }
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(lireTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem(CLE, theme); } catch { /* ignoré */ }
  }, [theme]);

  const sombre = theme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(sombre ? 'light' : 'dark')}
      aria-label={sombre ? 'Passer en mode clair' : 'Passer en mode sombre'}
      title={sombre ? 'Mode clair' : 'Mode sombre'}
      className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full border border-tk-border transition-colors
        ${sombre ? 'bg-white/5 text-white hover:bg-white/10' : 'bg-black/5 text-slate-500 hover:bg-black/10'}`}
    >
      {/* Soleil en mode sombre (pour aller vers le clair), Lune en mode clair */}
      {sombre ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}
