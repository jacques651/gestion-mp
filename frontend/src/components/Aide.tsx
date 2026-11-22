// Parties 6.3, 7 et 13 du manuel · Aide contextuelle : bloc d'explication en haut de page et infobulle « ? »
import type { ReactNode } from 'react';
import { HelpCircle, Info } from 'lucide-react';

/** Infobulle accessible : survol, focus clavier (Tab) ou appui long sur écran tactile ; texte aussi dans `title`. */
export function Aide({ texte }: { texte: string }) {
  return (
    <span className="group relative ml-1 inline-flex align-middle" tabIndex={0} role="img" aria-label={texte} title={texte}>
      <HelpCircle className="h-3.5 w-3.5 text-tk-muted group-hover:text-tk-accent group-focus:text-tk-accent" aria-hidden />
      <span role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-lg border border-tk-border bg-tk-card p-2.5 text-xs font-normal leading-snug text-tk-text shadow-lg group-hover:block group-focus:block">
        {texte}
      </span>
    </span>
  );
}

/** Encadré « À quoi sert cette page ? » placé sous le bandeau. */
export function Explication({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-tk-border bg-[color-mix(in_srgb,var(--tk-accent)_8%,transparent)] p-4 text-sm leading-relaxed">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-tk-accent" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
