// Partie 19.3 : vérifier la structure responsive du formulaire sans dépendance DOM supplémentaire.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CreateMarchePage } from '@frontend/features/offres/CreateMarchePage';

describe('Présentation du formulaire de création de marché', () => {
  it('centre la carte et réserve deux colonnes uniquement à partir du format moyen', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(CreateMarchePage)));

    expect(html).toContain('<div class="mx-auto w-full max-w-6xl">');
    expect(html).toMatch(/<form class="[^"]*\bw-full\b[^"]*\bgrid-cols-1\b[^"]*\bgap-6\b[^"]*\bmd:grid-cols-2\b/);
    expect(html).not.toContain('sm:col-span-2');

    const champs = [...html.matchAll(/<label class="([^"]*)">([^<]+)/g)];
    expect(champs).toHaveLength(7);
    const champsLarges = champs.filter(([, classes]) => classes.includes('md:col-span-2'));
    expect(champsLarges.map(([, , titre]) => titre)).toEqual([
      'Titre (objet du marché)',
      'Autorité contractante',
      'Personne Responsable des Marchés (PRM), facultatif',
    ]);
    expect(champs.filter(([, classes]) => !classes.includes('md:col-span-2')).map(([, , titre]) => titre)).toEqual([
      'Numéro du DAO', 'Date limite de dépôt', 'Épicentre d’exécution', 'Caution exigée (FCFA)',
    ]);
    expect(html).toMatch(/<div class="flex justify-end gap-2 md:col-span-2">/);
  });
});
