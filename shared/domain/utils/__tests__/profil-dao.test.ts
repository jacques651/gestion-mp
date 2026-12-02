// Profil du DAO : lecture d'un vrai DAO de demande de prix (extraits, tableaux « a | b »), ordre IC 9.1, colonnes des formulaires
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { comparerSignatures, extraireProfilDao, garantieDuLot, nombreDans } from '@domain/utils/profil-dao';
import { extraireOrdreDao } from '@domain/utils/modeles-dao';
import { construireFormulaire, type DonneesFormulaire } from '@domain/utils/formulaires';

const texte = fs.readFileSync(new URL('./fixtures/dao-dpx-extraits.txt', import.meta.url), 'utf8');

describe('Profil du DAO', () => {
  const p = extraireProfilDao(texte);
  it('garanties par lot, copies, enveloppe, validité, agrément', () => {
    expect(p.garanties.valeur).toEqual([{ lot: 'Lot 1', montant: 800000 }, { lot: 'Lot 2', montant: 500000 }, { lot: 'Lot 3', montant: 50000 }]);
    expect(p.garanties.source).toBe('IC 15.2');
    expect(p.copies.valeur).toBe(2);
    expect(p.mentionEnveloppe.valeur).toContain('A NE PAS OUVRIR');
    expect(p.validiteJours.valeur).toBe(70);
    expect(p.agrement.valeur).toBe('B1');
    expect(garantieDuLot(p, 'Lot 2 : Construction…')).toBe(500000);
  });
  it('personnel clé et matériel minimum (Annexe A)', () => {
    expect(p.personnel.valeur.map((x) => x.poste)).toEqual(['Conducteur des travaux', 'Chef de chantier BTP', 'Electricien', 'Macon', 'Ferrailleur', 'Peintre']);
    expect(p.personnel.valeur[1]).toMatchObject({ nombre: 1, similaires: 'Un (01)' });
    expect(p.materiel.valeur[0]).toEqual({ designation: 'Camion ben d’une capacité de 8 m3 minimum', nombre: '01' });
  });
  it('colonnes des formulaires MTC, PER-1, MAT ; ordre IC 9.1 sur une seule cellule', () => {
    const codes = p.formulaires.valeur.map((x) => x.code);
    expect(codes).toEqual(expect.arrayContaining(['PLAN_CHARGE', 'PERSONNEL', 'MATERIEL']));
    expect(p.formulaires.valeur.find((x) => x.code === 'PLAN_CHARGE')!.colonnes).toHaveLength(10);
    const o = extraireOrdreDao(texte);
    expect(o.technique.slice(0, 3)).toEqual(['GARANTIE', 'PROCURATION', 'RENSEIGNEMENTS']);
    expect(o.financiere).toEqual(['LETTRE_SOUMISSION', 'BPU', 'DQE']);
  });
  it('formulaire rendu avec le titre et les colonnes du DAO', () => {
    const d = { entreprise: { raisonSociale: 'A', adresse: null, telephone: null, email: null, ifu: null, rccm: null, qualiteSignataire: null }, marche: { numeroDao: 'DPX', objetMarche: 'Travaux', autoriteContractante: 'C', lot: null, nomPrm: null },
      lieu: 'O', date: '2026-01-01', personnel: [], similaires: [], neant: [], colonnesDao: [{ code: 'MATERIEL', titre: 'Formulaire MAT : Liste', colonnes: ['A', 'B', 'C', 'D'] }] } as DonneesFormulaire;
    const f = construireFormulaire('MATERIEL', d);
    expect(f.titre).toBe('FORMULAIRE MAT : LISTE');
    expect(f.tableau!.entetes).toEqual(['A', 'B', 'C', 'D']);
    expect(f.tableau!.lignes[0]).toHaveLength(4);
  });
  it('bibliothèque : différences de formulaires ; nombres en lettres', () => {
    expect(comparerSignatures(['Formulaire MTC', 'Formulaire PER-1'], ['Formulaire MTC', 'Formulaire ELI – 1.2'])).toEqual({ ajoutes: ['Formulaire PER-1'], retires: ['Formulaire ELI – 1.2'] });
    expect(nombreDans('deux (02) copies')).toBe(2);
    expect(nombreDans('trois copies')).toBe(3);
  });
});

describe('Formulaires au modèle du DAO', () => {
  it('ELI-1.1, déclaration de garantie et engagement repris mot pour mot, crochets remplis', async () => {
    const { extraireModelesFormulaires } = await import('@domain/utils/formulaires-dao');
    const m = extraireModelesFormulaires(texte);
    expect(Object.keys(m).sort()).toEqual(['DECLARATION_GARANTIE', 'ENGAGEMENT_DEONTOLOGIE', 'RENSEIGNEMENTS']);
    const d = { entreprise: { raisonSociale: 'AGRIDI SARL', adresse: '02 BP 5997 Ouaga 02', telephone: '78 80 11 61', email: 'a@b.bf', ifu: '1', rccm: 'R', anneeEnregistrement: 2010, qualiteSignataire: 'La Gérante', signataireNom: 'SAWADOGO Sonia' },
      marche: { numeroDao: 'DDPX N°2026-003', objetMarche: 'Travaux', autoriteContractante: 'Commune de Boussouma', lot: null, nomPrm: null },
      lieu: 'Ouagadougou', date: '2026-09-02', personnel: [], similaires: [], neant: [], modelesDao: m } as DonneesFormulaire;
    const r = construireFormulaire('RENSEIGNEMENTS', d);
    expect(r.titre).toBe('FORMULAIRE ELI – 1.1 : FORMULAIRE DE RENSEIGNEMENTS SUR LE CANDIDAT');
    const t = r.paragraphes.join('\n');
    expect(t).toContain('1. Nom du Soumissionnaire: AGRIDI SARL');
    expect(t).toContain('4. Année d’enregistrement du Soumissionnaire : 2010');
    expect(t).toContain('Fait à Ouagadougou, le 2 septembre 2026');
    const g = construireFormulaire('DECLARATION_GARANTIE', d).paragraphes.join('\n');
    expect(g).toContain('Commune de Boussouma');
    expect(g).toContain('Nous soussignés, déclarons que');
    const { construireEngagement } = await import('@domain/utils/documents-entreprise');
    const e = construireEngagement(d).paragraphes.join('\n');
    expect(e).toContain('Je soussigné, SAWADOGO Sonia, déclare avoir pris connaissance');
    expect(e).toContain('Entreprise représentée : AGRIDI SARL');
  });
});
