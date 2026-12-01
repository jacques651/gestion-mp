// Parties 5, 6, 10 et 19.3 · Pages : fiche entreprise (IFU, logo), experts, page de garde, création de marché
import { createElement } from 'react';
import { ETAPES_FICHE } from '@domain/rules/fiche-entreprise.rules';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { EntrepriseDetail, MarcheVue } from '@domain/entities';
import { ExpertsPage } from '@frontend/features/experts/ExpertsPage';
import { ApercuPageDeGarde } from '@frontend/features/page-garde/PageDeGardePage';
import { CreateMarchePage } from '@frontend/features/offres/CreateMarchePage';
import { Sidebar } from '@frontend/components/Layout/Sidebar';

vi.mock('@frontend/contexts/AuthContext', () => ({ useAuth: () => ({ user: { nom: 'Test', role: 'ADMIN' } }) }));
const rendre = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(MemoryRouter, null, el));

describe('Fiche entreprise', () => {
  // « Mon entreprise » est fusionnée dans la fiche : IFU dans l'étape Identité, logo dans « Logo, en-tête et fiscalité »
  const fiche = readFileSync(new URL('../frontend/src/features/parametres/FicheEntreprisePage.tsx', import.meta.url), 'utf8');
  const visuel = readFileSync(new URL('../frontend/src/features/parametres/IdentiteVisuelle.tsx', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../frontend/src/App.tsx', import.meta.url), 'utf8');
  it('IFU modifiable, import du logo (PNG/JPG, 1 Mo), régime d’imposition ; une seule page', () => {
    expect(ETAPES_FICHE[0].champs.map((c) => c.cle)).toContain('ifu');
    expect(fiche).toContain('<IdentiteVisuelle');
    expect(visuel).toContain('accept="image/png,image/jpeg"');
    expect(visuel).toContain('TAILLE_MAX_LOGO');
    expect(visuel).toContain('Régime d’imposition');
    expect(app).toContain('<Route path="/parametres/entreprise" element={<FicheEntreprisePage />} />');
    expect(app).not.toContain('EntreprisePage }');
  });
});

describe('Experts (CV)', () => {
  it('liste, fiche et téléchargement du CV', () => {
    const html = rendre(createElement(ExpertsPage, { expertsInitiaux: [{ id: 1, entrepriseId: 1, nomComplet: 'Awa OUEDRAOGO', postePropose: 'Chef de mission',
      dateNaissance: null, nationalite: null, telephone: null, email: null, anneesExperience: 12, langues: null, diplomes: [], experiences: [], referencesTexte: '' }] }));
    for (const t of ['Awa OUEDRAOGO', 'Chef de mission', 'Nouvel expert', 'Formation et diplômes', 'Expérience professionnelle', 'title="Télécharger le CV"']) expect(html).toContain(t);
  });
});

describe('Page de garde', () => {
  it('aperçu : titre, référence, sous-titre, mention, soumissionnaire', () => {
    const marche = { id: 1, numeroDao: 'AOO N°2026-200', autoriteContractante: 'Commune de Kaya', objetMarche: 'x' } as MarcheVue;
    const html = renderToStaticMarkup(createElement(ApercuPageDeGarde, { p: { marcheId: 1, titre: 'Réponse au Dossier de Demande de Prix', sousTitre: 'Travaux de construction', avecLogo: true },
      marche, entreprise: { raisonSociale: 'A SARL', ifu: 'IFU-A' } as EntrepriseDetail, mention: 'OFFRE FINANCIÈRE', logo: null }));
    for (const t of ['Réponse au Dossier de Demande de Prix', 'Référence : AOO N°2026-200', 'Travaux de construction', 'OFFRE FINANCIÈRE', 'A SARL', 'Commune de Kaya']) expect(html).toContain(t);
  });
  it('menu : Page de garde et Experts (CV)', () => {
    const html = rendre(createElement(Sidebar));
    expect(html).toContain('href="/page-de-garde"');
    expect(html).toContain('href="/experts"');
  });
});

describe('Création de marché', () => {
  it('objet en zone de texte, autorité limitée à 255 caractères avec compteur', () => {
    const html = rendre(createElement(CreateMarchePage));
    expect(html).toMatch(/<textarea required="" rows="3"[^>]*placeholder="Fourniture de matériel informatique"/);
    expect(html).toContain('maxLength="255"');
    expect(html).toContain('0/255');
  });
});
