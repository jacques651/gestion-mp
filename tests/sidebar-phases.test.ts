// Partie 20.5 · Menu organisé en 4 phases : titres, ordre des liens, et chaque lien mène à une page existante
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SECTIONS, Sidebar } from '@frontend/components/Layout/Sidebar';

const rendre = (chemin = '/dashboard') => renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [chemin] }, createElement(Sidebar)));
const app = readFileSync(new URL('../frontend/src/App.tsx', import.meta.url), 'utf8');

describe('Menu par phases', () => {
  it('4 sections avec les bons titres, dans l’ordre', () => {
    expect(SECTIONS.map((s) => s.titre)).toEqual(['Phase 1 : Préparation', 'Phase 2 : Analyse', 'Phase 3 : Montage', 'Phase 4 : Finalisation']);
    const html = rendre();
    for (const s of SECTIONS) {
      expect(html).toContain(`aria-label="${s.titre}"`);
      expect(html).toContain(`<p class="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-tk-muted">${s.titre}</p>`);
    }
    expect(html).toContain('my-4 flex flex-col gap-1');
  });

  it('liens attendus dans chaque phase', () => {
    const libelles = SECTIONS.map((s) => s.liens.map((l) => l.libelle));
    expect(libelles[0]).toEqual(['Données requises', 'Fiche de l’entreprise', 'Dossier Administratif (SECOP)', 'Experts (CV)']);
    expect(libelles[1]).toEqual(['Importer un DAO', 'Mercuriale', 'Comparateur de prix', 'Contrôle Mercuriale']);
    expect(libelles[2]).toEqual(['Nouveau projet', 'Soumissions', 'Simulateur déboursé', 'Lettres']);
    expect(libelles[3]).toEqual(['Page de garde', 'Dossiers', 'Tableau de bord']);
  });

  it('chaque lien mène à une page déclarée dans le routeur, avec un titre de page', () => {
    const html = rendre();
    for (const l of SECTIONS.flatMap((s) => s.liens)) {
      expect(html).toContain(`href="${l.vers}"`);
      expect(app).toContain(`<Route path="${l.vers}" element=`);
      expect(app).toMatch(new RegExp(`'${l.vers.replace(/\//g, '\\/')}': '`));
    }
  });

  it('onglet actif surligné (couleur d’accent sarcelle)', () => {
    const html = rendre('/mercuriale');
    expect(html).toMatch(/<a aria-current="page" class="[^"]*text-tk-accent[^"]*" href="\/mercuriale"/);
  });

  it('écran étroit : bandeau avec menu déroulant fermé par défaut ; colonne à partir de 900 px', () => {
    const html = rendre('/lettres');
    expect(html).toContain('min-[900px]:hidden');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toMatch(/<span class="truncate">Lettres<\/span>/);
    expect(html).toContain('sticky top-0 hidden h-screen w-64');
    expect(app).toContain('min-[900px]:flex-row');
  });
});
