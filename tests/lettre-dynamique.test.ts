// Partie 5 · Lettre dynamique : formulaire pré-rempli, aperçu identique au texte du manuel, navigation (rendu sans serveur)
import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { EntrepriseDetail } from '@domain/entities';
import type { DetailMarche } from '@frontend/features/marches/marches.api';
import { LettreMarchePage } from '@frontend/features/lettres/LettreMarchePage';
import { LettresGenerees } from '@frontend/features/lettres/LettresPage';

vi.mock('@frontend/contexts/AuthContext', () => ({ useAuth: () => ({ user: { nom: 'Jacques KORGO', role: 'ADMIN' } }) }));

const entreprise = { id: 1, raisonSociale: 'BURKINA TECH SARL', ifu: '00012345A', rccm: 'BF-OUA-1', regimeImposition: 'RNI', statutJeunePme: false,
  adresse: '01 BP 100 Ouagadougou', telephone: '70 00 00 00', email: 'contact@bt.bf', banqueCaution: 'Coris Bank', qualiteSignataire: 'Gérant' } as EntrepriseDetail;
const detail = {
  marche: { id: 7, numeroDao: 'AOO N°2026-042', autoriteContractante: 'Ministère de la Santé', objetMarche: 'Fournitures de bureau', nomPrm: null,
    epicentreExecution: 'OUAGADOUGOU', dateLimiteDepot: '2026-12-15T09:00:00.000Z', montantCautionExige: 400000 },
  lignes: [{ totalHT: 1000000 }], pieces: [], verification: null,
} as unknown as DetailMarche;

const rendre = () => renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/marches/7/lettre'] },
  createElement(Routes, null, createElement(Route, { path: '/marches/:id/lettre', element: createElement(LettreMarchePage, { donneesInitiales: { detail, entreprise } }) }))));

describe('Lettre de soumission dynamique', () => {
  const html = rendre();
  it('la page du dossier ne propose que la lettre au modèle du DAO (plus de lettre rédigée par l’application)', () => {
    expect(html).toContain('AOO N°2026-042');
    expect(html).not.toContain('Télécharger la Lettre de Soumission');
    expect(html).not.toContain('Notre offre reste valable');
    const source = readFileSync(new URL('../frontend/src/features/lettres/LettreMarchePage.tsx', import.meta.url), 'utf8');
    expect(source).toContain('<LettreConformeDao');
  });
  it('liste des lettres générées et bouton « Modifier la lettre » du marché', () => {
    const liste = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(LettresGenerees, { lettresInitiales: [{
      id: 1, marcheId: 7, numeroDao: 'AOO N°2026-042', objetMarche: 'Fournitures', validiteJours: 120, lieu: 'Koudougou', signataireNom: 'Awa',
      qualiteSignataire: 'DG', financementExterieur: false, totalTTC: 1180000, creeLe: '2026-11-22T10:00:00.000Z' }] })));
    expect(liste).toContain('120 j · Koudougou');
    expect(liste).toContain('href="/marches/7/lettre"');
    const source = readFileSync(new URL('../frontend/src/features/offres/MarcheDetailPage.tsx', import.meta.url), 'utf8');
    expect(source).toContain('to={`/marches/${id}/lettre`}');
    expect(source).toContain('Modifier la lettre');
  });
});
