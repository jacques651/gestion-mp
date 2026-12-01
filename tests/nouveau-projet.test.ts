// Projet · page « Créer un nouveau projet » : procédures, deux offres, pièces exigées, transmission du choix
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { NouveauProjetPage, adresseProjet } from '@frontend/features/offres/NouveauProjetPage';
import { lireProjetAdresse } from '@frontend/features/offres/ChampsProjet';
import { SCHEMA_OFFRES, pieceSchemaExigee } from '@domain/rules/procedure.rules';

describe('Créer un nouveau projet', () => {
  it('affiche les six procédures et les pièces des deux offres dans l’ordre du schéma', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(NouveauProjetPage)));
    for (const t of ['ODS', 'Offre de services', 'Consultation restreinte', 'Manifestation d’intérêt', 'Demande de prix', 'Appel d’offres', 'Autres (nommer)', 'Pièces que votre dossier devra contenir', 'Importer le DAO', 'Saisir à la main',
      'Offre technique', 'Offre financière', 'Reçu d’achat de dossier', 'Marchés similaires', 'Liste des fournitures et calendrier de livraison']) expect(html).toContain(t);
    expect(SCHEMA_OFFRES.technique).toHaveLength(16);
    expect(SCHEMA_OFFRES.financiere).toHaveLength(5);
  });
  it('pièces exigées selon la nature ; AMI sans offre financière', () => {
    const fiches = SCHEMA_OFFRES.technique.find((p) => p.code === 'FICHES_TECHNIQUES')!;
    expect(pieceSchemaExigee(fiches, { procedure: 'DPX', nature: 'FOURNITURES' })).toBe(true);
    expect(pieceSchemaExigee(fiches, { procedure: 'DPX', nature: 'TRAVAUX' })).toBe(false);
    expect(SCHEMA_OFFRES.financiere.some((p) => pieceSchemaExigee(p, { procedure: 'AMI', nature: 'SERVICES' }))).toBe(false);
  });
  it('transmet le choix à l’import du DAO et à la saisie manuelle', () => {
    const url = adresseProjet('/marches/importer', { procedure: 'AUTRE', autre: 'Entente directe', nature: 'SERVICES' });
    expect(url).toBe('/marches/importer?procedure=AUTRE&autre=Entente+directe&nature=SERVICES');
    expect(lireProjetAdresse(new URLSearchParams(url.split('?')[1]))).toEqual({ typeProcedure: 'AUTRE', procedureAutre: 'Entente directe', natureMarche: 'SERVICES' });
    expect(lireProjetAdresse(new URLSearchParams('procedure=XYZ&nature=ABC'))).toEqual({ typeProcedure: '', procedureAutre: '', natureMarche: '' });
  });
});
