// Projet · étapes guidées du dossier et tableau de bord
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { MarcheVue } from '@domain/entities';
import { etapesProjet } from '@frontend/features/offres/EtapesProjet';
import { CreerProjetRapide } from '@frontend/features/dashboard/DashboardProjets';

const m = { id: 1, numeroDao: 'DPX N°1', objetMarche: 'Travaux', autoriteContractante: 'Commune', dateLimiteDepot: null, montantCautionExige: 1000, typeProcedure: 'DPX', statutSoumission: 'BROUILLON' } as unknown as MarcheVue;

describe('Étapes du projet', () => {
  it('signale les références manquantes, les lignes sans prix et le dépôt à faire', () => {
    const e = etapesProjet(m, [{ prixUnitaireHT: 0 }], null);
    expect(e.map((x) => x.etat)).toEqual(['FAITE', 'EN_COURS', 'FAITE', 'EN_COURS', 'A_FAIRE']);
    expect(e[1].detail).toContain('date limite');
    expect(e[3].detail).toBe('1 ligne sans prix');
  });
  it('AMI : offre financière sans objet ; statut déposé', () => {
    const e = etapesProjet({ ...m, typeProcedure: 'AMI', statutSoumission: 'DEPOSE' } as MarcheVue, [], null);
    expect(e[3].detail).toBe('Sans objet (AMI)');
    expect(e[4]).toMatchObject({ etat: 'FAITE', detail: 'Déposé' });
  });
  it('tableau de bord : les six procédures mènent à « Créer un nouveau projet »', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(CreerProjetRapide)));
    for (const t of ['ODS', 'CR', 'AMI', 'DPX', 'AO', 'AUTRE']) expect(html).toContain(`href="/projets/nouveau?procedure=${t}"`);
  });
});
