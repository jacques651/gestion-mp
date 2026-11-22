// Partie 20.5 · Bandeau d'en-tête de page (titre + description, dégradé du thème)
import type { ReactNode } from 'react';

export function PageBanner({ titre, description, icone }: { titre: string; description?: string; icone?: ReactNode }) {
  return (
    <div className="mb-6 flex items-center gap-4 rounded-xl border border-tk-border bg-tk-card bg-tk-halo p-5">
      {icone && (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--tk-accent)_15%,transparent)] text-tk-accent">
          {icone}
        </span>
      )}
      {/* Partie 20.5 · Textes longs (objet ou autorité importés d'un DAO) : 2 lignes au plus, texte complet au survol */}
      <div className="min-w-0">
        <h2 className="line-clamp-2 break-words text-xl font-semibold" title={titre}>{titre}</h2>
        {description && <p className="line-clamp-2 break-words text-sm text-tk-muted" title={description}>{description}</p>}
      </div>
    </div>
  );
}
