// Parties 6.3, 7, 13 · Pages expliquées : texte d'introduction et infobulles d'aide (rendu sans serveur)
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@frontend/contexts/AuthContext', () => ({ useAuth: () => ({ user: { nom: 'Test', role: 'ADMIN' } }) }));

const rendre = async (chemin: string, nom: string) => {
  const mod = await import(chemin) as Record<string, ComponentType>;
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(mod[nom])));
};
const infobulles = (html: string) => (html.match(/role="tooltip"/g) ?? []).length;

describe('Aide contextuelle', () => {
  it('Simulateur : définition du déboursé sec et une infobulle par champ', async () => {
    const html = await rendre('@frontend/features/soumission/SimulateurDeboursePage', 'SimulateurDeboursePage');
    expect(html).toContain('Le déboursé sec est le coût direct de votre prestation (matériaux + main-d’œuvre + matériel).');
    expect(html).toContain('Le simulateur ajoute les frais généraux et votre marge pour calculer le prix de vente.');
    expect(infobulles(html)).toBeGreaterThanOrEqual(8);
  });

  it('SECOP : nouveau nom et rôle de la page', async () => {
    const html = await rendre('@frontend/features/secop/PiecesSecopPage', 'PiecesSecopPage');
    expect(html).toContain('Dossier Administratif (SECOP)');
    expect(html).toContain('Le logiciel vérifie leur validité à la date limite de dépôt');
  });

  it('Contrôle Mercuriale : nouveau nom et explication ARCOP', async () => {
    const html = await rendre('@frontend/features/offres/LigneOffreForm', 'LigneOffreForm');
    expect(html).toContain('Contrôle Mercuriale');
    expect(html).toContain("Compare vos prix avec les plafonds officiels de l&#x27;ARCOP pour éviter les rejets");
  });

  it('Mercuriale : tableau, recherche et filtre de catégorie', async () => {
    const html = await rendre('@frontend/features/mercuriale/MercurialePage', 'MercurialePage');
    for (const t of ['Code', 'Désignation', 'Unité', 'Prix min', 'Prix moyen', 'Prix max', 'type="search"', 'Catégorie']) expect(html).toContain(t);
  });

  it('Menu : libellés renommés', async () => {
    const html = await rendre('@frontend/components/Layout/Sidebar', 'Sidebar');
    expect(html).toContain('Contrôle Mercuriale');
    expect(html).toContain('Dossier Administratif (SECOP)');
    expect(html).not.toContain('Vérification des prix');
  });
});
