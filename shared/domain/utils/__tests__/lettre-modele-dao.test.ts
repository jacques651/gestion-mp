// Lettre de soumission conforme au DAO : extraction du modèle, champs entre crochets, pré-remplissage, rendu
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { champsManquants, champsModele, exclusParDefaut, extraireModeleLettre, proposerValeur, rendreLettreDao } from '@domain/utils/lettre-modele-dao';

// Extrait réel d'un DAO (Section III) précédé d'un sommaire et suivi du formulaire suivant
const modeleBrut = fs.readFileSync(path.join(__dirname, 'modele-lettre-dpx.txt'), 'utf8');
const texteDao = `Sommaire\n10.Lettre de soumission, bordereau de prix11\nSection III : Formulaires de soumission\n${modeleBrut}\nFormulaires de Bordereaux des prix et Devis quantitatif et estimatif\nA.Préambule`;
const d = { date: '2026-12-01', lieu: 'Ouagadougou', autorite: 'Commune de Boussouma', numeroDao: 'DPX N°2026-003', objet: 'Travaux de construction', lot: 'lot 1',
  totalHT: 1000000, totalTTC: 1180000, raisonSociale: 'AGRIDI SARL', signataire: 'SAWADOGO Awa', qualite: 'La Gérante', delaiJours: 90, adresse: null };

describe('Lettre conforme au modèle du DAO', () => {
  const m = extraireModeleLettre(texteDao)!;
  it('extrait le modèle tel quel, sans le sommaire ni le formulaire suivant', () => {
    expect(m.startsWith('Lettre de soumission de l’offre')).toBe(true);
    expect(m).toContain('Nous, les soussignés attestons que :');
    expect(m.trim().endsWith('Annexe : [Sous-traitance, le cas échéant]')).toBe(true);
    expect(m).not.toContain('Préambule');
  });
  it('liste les champs entre crochets et les pré-remplit', () => {
    const c = champsModele(m);
    expect(c[0]).toBe('Insérer la date (jour, mois, année) de remise de l’offre');
    expect(c).not.toContain('Ou');
    const v = (champ: string) => proposerValeur(c.find((x) => x.includes(champ))!, d);
    expect(v('date (jour')).toBe('1 décembre 2026');
    expect(v('additifs')).toBe('NÉANT');
    expect(v('Autorité contractante')).toBe('Commune de Boussouma');
    expect(v('prix total')).toBe('un million cent quatre-vingt mille (1 180 000)');
    expect(v('personne signataire')).toBe('SAWADOGO Awa');
    expect(v('nom complet du Candidat')).toBe('AGRIDI SARL');
  });
  it('rend la lettre : consigne et variantes retirées, champs remplacés, champs vides signalés', () => {
    const valeurs = Object.fromEntries(champsModele(m).map((c) => [c, proposerValeur(c, d)]));
    const r = rendreLettreDao(m, { valeurs, exclus: exclusParDefaut(m) });
    const texte = r.map((p) => p.texte).join('\n');
    expect(texte).not.toContain('Le soumissionnaire remplit la lettre');
    expect(texte).not.toContain('[Ou');
    expect(texte).toContain('Le prix total de notre offre, hors rabais offerts à l’alinéa (d) ci-après est de : un million cent quatre-vingt mille (1 180 000) FCFA');
    expect(texte).not.toContain('montants minimum et maximum');
    expect(r.some((p) => p.manquant)).toBe(false);
    const vide = rendreLettreDao(m, { valeurs: { ...valeurs, 'Insérer le nom complet de l’Autorité contractante': '' }, exclus: exclusParDefaut(m) });
    expect(vide.find((p) => p.texte.startsWith('À l’attention'))).toMatchObject({ manquant: true, texte: 'À l’attention de : [Insérer le nom complet de l’Autorité contractante]' });
    expect(champsManquants(m, { valeurs: {}, exclus: exclusParDefaut(m) })).toContain('Insérer le nom complet du Candidat');
  });
});
