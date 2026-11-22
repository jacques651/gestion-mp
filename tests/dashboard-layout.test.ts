// Partie 25 : vérifier les cartes réellement rendues sans appeler le serveur.
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '@frontend/features/dashboard/DashboardPage';

vi.mock('@frontend/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { nom: 'Aminata', entrepriseNom: 'Entreprise de test', role: 'ADMIN' } }),
}));

const rendre = () => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(DashboardPage)));

describe('Présentation du tableau de bord', () => {
  it('nettoie les textes des anciens dossiers au moment de leur affichage', () => {
    const source = readFileSync(new URL('../frontend/src/features/dashboard/DashboardPage.tsx', import.meta.url), 'utf8');
    for (const champ of ['numeroDao', 'objetMarche', 'autoriteContractante']) {
      expect(source).toContain(`{nettoyerTexte(m.${champ})}`);
    }
  });
  it('centre la page et le bandeau d’accueil sur toute la largeur', () => {
    const html = rendre();
    expect(html).toContain('<div class="mx-auto w-full max-w-6xl space-y-6">');
    expect(html).toContain('<div class="mx-auto w-full text-center [&amp;&gt;div]:justify-center">');
    expect(html).toContain('Bienvenue, Aminata');
    expect(html).toContain('Entreprise de test · Administrateur');
    expect(html).not.toContain('\u2014');
  });

  it('répartit les quatre cartes existantes sur une, deux puis quatre colonnes', () => {
    const html = rendre();
    expect(html).toContain('<div class="grid w-full grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">');
    expect([...html.matchAll(/class="group flex w-full /g)]).toHaveLength(4);
  });

  it('conserve les cartes licence et derniers dossiers pleine largeur', () => {
    const html = rendre();
    const sections = [...html.matchAll(/<section class="([^"]*)">/g)];
    expect(sections).toHaveLength(2);
    for (const [, classes] of sections) expect(classes.split(/\s+/)).toContain('w-full');
    expect(html).toContain('Derniers dossiers');
    expect(html).toContain('Statut de la licence');
  });

  it('préserve les quatre destinations de raccourcis et les deux actions principales', () => {
    const html = rendre();
    for (const chemin of ['/marches', '/offres', '/secop', '/lettres', '/marches/importer', '/marches/nouveau']) {
      expect(html).toContain(`href="${chemin}"`);
    }
  });
});
