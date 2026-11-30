// Priorités 4, 5, 7, 8, 9 et 10 · Rendu des nouvelles pages et composants
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { LigneOffreVue } from '@domain/entities';
import { MarchesSimilairesPage } from '@frontend/features/references/MarchesSimilairesPage';
import { MaterielPage } from '@frontend/features/references/MaterielPage';
import { FiltresSoumissions } from '@frontend/features/marches/FiltresSoumissions';
import { LigneDqeEdition } from '@frontend/features/offres/LigneDqeEdition';
import { PiecesExpert } from '@frontend/features/experts/PiecesExpert';
import { EXPERT_VIDE } from '@frontend/features/experts/ExpertsPage';

const rendre = (e: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(MemoryRouter, null, e));

describe('Nouvelles pages AGRIDI', () => {
  it('P8 · marchés similaires : colonnes et total', () => {
    const html = rendre(createElement(MarchesSimilairesPage, { initiaux: [{ id: 1, reference: 'DPX 2024-011', objet: 'Salles de classes', montant: 24500000, annee: 2024, client: 'Commune de Pissila' }] }));
    for (const t of ['Marchés similaires', 'DPX 2024-011', 'Commune de Pissila', '2024', 'Total (1)']) expect(html).toContain(t);
  });
  it('P10 · matériel : justificatifs par type', () => {
    const html = rendre(createElement(MaterielPage, { initiaux: [{ id: 1, designation: 'Bétonnière 350 L', quantite: 1, annee: null, etat: 'Bon', appartenance: 'LOCATION', immatriculation: null,
      justificatifs: [{ type: 'FACTURE', fichier: 'materiel-x.pdf', nomOrigine: 'facture.pdf' }] }] }));
    for (const t of ['Bétonnière 350 L', 'Location', 'Facture', 'Carte grise', 'Mise à disposition', 'facture.pdf', 'Joindre']) expect(html).toContain(t);
  });
  it('P5 · filtres : quatre listes et compteur', () => {
    const html = rendre(createElement(FiltresSoumissions, { valeur: {}, onChange: () => undefined, statuts: ['BROUILLON'], autorites: ['Commune de Kaya'], nombre: 1, total: 2 }));
    for (const t of ['aria-label="Statut"', 'aria-label="Type"', 'aria-label="Date limite"', 'aria-label="Autorité contractante"', 'Urgent (7 jours)', 'Commune de Kaya', '1 / 2']) expect(html).toContain(t);
  });
  it('P7 · ligne du DQE en édition', () => {
    const l: LigneOffreVue = { id: 1, numItem: 'I.2', designation: 'Décapage', codeArticle: null, unite: 'm²', quantite: 238.913, prixUnitaireHT: 500, totalHT: 119456.5, alerteMercuriale: 'CONFORME' };
    const html = renderToStaticMarkup(createElement('table', null, createElement('tbody', null, createElement(LigneDqeEdition, { ligne: l, onValider: async () => undefined, onAnnuler: () => undefined }))));
    for (const t of ['value="I.2"', 'value="Décapage"', 'value="238.913"', 'title="Enregistrer"', 'title="Annuler"']) expect(html).toContain(t);
  });
  it('P9 · alerte d’année de diplôme et case « Ignorer »', () => {
    const f = { ...EXPERT_VIDE, dateNaissance: '1990-01-01', diplomes: [{ annee: '1998', diplome: 'BTS', etablissement: '' }] };
    const html = renderToStaticMarkup(createElement(PiecesExpert, { f, maj: () => undefined, actuel: null, onFichier: () => undefined, onErreur: () => undefined }));
    for (const t of ['Années de diplôme à vérifier', 'Ignorer l’avertissement', 'Inclure le diplôme en fin de CV', 'Enregistrez d’abord l’expert']) expect(html).toContain(t);
  });
});

describe('Étape 1 · Complétude du dossier', () => {
  it('bandeau, pastille et alerte des dossiers urgents', async () => {
    const { BandeauCompletude, ListePieces } = await import('@frontend/features/dossier/ChecklistDossier');
    const { PastilleCompletude } = await import('@frontend/features/dossier/PastilleCompletude');
    const { dossiersUrgentsIncomplets } = await import('@frontend/features/dossier/AlertesDossiers');
    const c = { pourcentage: 72, aCompleter: 9, complet: false, elements: [
      { code: 'LITIGES', partie: 'FORMULAIRES' as const, libelle: 'Litiges en cours', nature: 'NEANT' as const, statut: 'A_COMPLETER' as const, message: 'Joindre le formulaire rempli, ou déclarer « NÉANT ».' },
      { code: 'DQE', partie: 'FINANCIERE' as const, libelle: 'DQE', nature: 'GENEREE' as const, statut: 'OK' as const, message: '' },
    ] };
    const html = rendre(createElement('div', null, createElement(BandeauCompletude, { c, ouvert: true, onBasculer: () => undefined }),
      createElement(ListePieces, { c, marcheId: 1, onMaj: () => undefined, onErreur: () => undefined })));
    for (const t of ['Dossier complet à 72 %', '9 pièces à compléter', 'Litiges en cours', 'NÉANT', 'Non exigée', 'Joindre', 'Formulaires', 'Offre financière']) expect(html).toContain(t);
    expect(renderToStaticMarkup(createElement(PastilleCompletude, { c: { marcheId: 1, pourcentage: 100, aCompleter: 0, complet: true } }))).toContain('Complet');
    const m = (id: number, j: number) => ({ id, numeroDao: `DPX ${id}`, dateLimiteDepot: new Date(Date.parse('2026-11-28T08:00:00Z') + j * 86_400_000).toISOString() }) as never;
    const r = dossiersUrgentsIncomplets([m(1, 3), m(2, 30), m(3, 2)], [{ marcheId: 1, pourcentage: 50, aCompleter: 5, complet: false }, { marcheId: 2, pourcentage: 50, aCompleter: 5, complet: false }, { marcheId: 3, pourcentage: 100, aCompleter: 0, complet: true }], new Date('2026-11-28T08:00:00Z'));
    expect(r.map((x) => x.marche.id)).toEqual([1]);
  });
});

describe('Étape 3 · Pages', () => {
  it('renseignements de la société et formulaires du marché', async () => {
    const { RenseignementsSociete } = await import('@frontend/features/parametres/RenseignementsSociete');
    const { FormulairesEntreprise } = await import('@frontend/features/dossier/FormulairesEntreprise');
    const html = rendre(createElement('div', null, createElement(RenseignementsSociete), createElement(FormulairesEntreprise, { marcheId: 1, onErreur: () => undefined })));
    for (const t of ['Nom du signataire (gérant)', 'Année d’enregistrement', 'Catégorie de l’entreprise', 'Sexe du promoteur', 'Comptes bancaires',
      'Tous les formulaires (PDF)', 'Renseignements sur la société', 'Plan de charge', 'Déclaration de garantie']) expect(html).toContain(t);
  });
});

describe('Étape 4 · Dossier final', () => {
  it('quatre boutons : offre technique et financière, ORIGINAL et COPIE', async () => {
    const { DossierFinal } = await import('@frontend/features/dossier/DossierFinal');
    const html = renderToStaticMarkup(createElement(DossierFinal, { marcheId: 1, onErreur: () => undefined }));
    for (const t of ['Dossier final (PDF à imprimer)', 'Offre technique · ORIGINAL', 'Offre technique · COPIE', 'Offre financière · ORIGINAL', 'Offre financière · COPIE', 'PIÈCE À JOINDRE']) expect(html).toContain(t);
  });
});

describe('Archives · Dossiers montés', () => {
  it('Détail marché et page Dossiers', async () => {
    const { ArchivesMarche, ArchivesEntreprise } = await import('@frontend/features/dossiers/ArchivesMarche');
    const arch = [{ id: 1, marcheId: 2, numeroDao: 'DPX N°2026-003', objetMarche: 'Travaux', version: 1, libelle: 'Avant dépôt', taille: 250000, completude: 92, totalTTC: 1000, creeLe: '2026-11-29T10:00:00Z' }];
    const html = rendre(createElement('div', null, createElement(ArchivesMarche, { marcheId: 2, daoNomOrigine: 'DAO AGRIDI.docx', initiales: arch, onErreur: () => undefined }), createElement(ArchivesEntreprise, { initiales: arch })));
    for (const t of ['Enregistrer le dossier monté', 'DAO AGRIDI.docx', 'Version 1', 'Avant dépôt', '92 %', '244 Ko', 'Dossiers montés enregistrés', 'DPX N°2026-003']) expect(html).toContain(t);
  });
});

describe('Pages pleine largeur', () => {
  it('chaque page occupe toute la zone de contenu', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync(new URL('../frontend/src/index.css', import.meta.url), 'utf8');
    expect(css).toMatch(/main > \*\s*\{\s*max-width: none !important;\s*width: 100%;/);
  });
});
