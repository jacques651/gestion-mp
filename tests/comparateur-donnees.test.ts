// Parties 10 et 13.3 · Comparateur de prix et page Données requises (rendu sans serveur)
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { etatDonneesRequises } from '@domain/rules';
import { ComparateurPrixPage } from '@frontend/features/comparateur/ComparateurPrixPage';
import { DonneesRequisesPage } from '@frontend/features/donnees/DonneesRequisesPage';
import { Sidebar } from '@frontend/components/Layout/Sidebar';

vi.mock('@frontend/contexts/AuthContext', () => ({ useAuth: () => ({ user: { nom: 'Test', role: 'ADMIN' } }) }));
const rendre = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(MemoryRouter, null, el));

describe('Comparateur de prix', () => {
  it('propose la case « Utiliser la mercuriale », la comparaison côte à côte et le report au marché', () => {
    const html = rendre(createElement(ComparateurPrixPage));
    expect(html).toContain('Utiliser la mercuriale');
    expect(html).toMatch(/type="checkbox" checked=""/);
    expect(html).toContain('Prix mercuriale');
    expect(html).toContain('Prix saisi');
    expect(html).toContain('Ajouter au marché');
  });
  it('le marché accepte la ligne pré-remplie, y compris hors mercuriale', () => {
    const source = readFileSync(new URL('../frontend/src/features/offres/MarcheDetailPage.tsx', import.meta.url), 'utf8');
    for (const p of ["params.get('article')", "params.get('designation')", "params.get('quantite')", 'Hors mercuriale (désignation libre)']) expect(source).toContain(p);
  });
});

describe('Données requises', () => {
  const etat = etatDonneesRequises({ nombreMarches: 0, epicentreReference: 'OUAGADOUGOU', annee: 2026, versionsMercuriale: [],
    pieces: [], dateReference: '2026-11-22', entreprise: { ifu: '1', rccm: 'R', adresse: 'A' } });
  it('affiche le compteur global et un bouton par élément manquant', () => {
    const html = rendre(createElement(DonneesRequisesPage, { etatInitial: etat }));
    expect(html).toContain('1/4 éléments prêts');
    expect((html.match(/Manquant<\/span>/g) ?? []).length).toBe(3);
    expect(html).toContain('href="/marches/importer"');
    expect(html).toContain('CV des experts');
    expect(html).toContain('Bientôt disponible');
  });
  it('menu : « Données requises » en tête de la phase Préparation, et Comparateur de prix', () => {
    const html = rendre(createElement(Sidebar));
    // Priorité 7 : le tableau de bord passe en phase 4 ; « Données requises » ouvre la phase 1
    expect(html.indexOf('Données requises')).toBeGreaterThan(html.indexOf('Phase 1 : Préparation'));
    expect(html.indexOf('Données requises')).toBeLessThan(html.indexOf('Nouveau projet'));
    expect(html).toContain('Comparateur de prix');
  });
});
