// Partie 13.5 — Mercuriale d'exemple (OUAGADOUGOU, 2026), partagée par seed:mercuriale et seed:demo
import fs from 'node:fs';
import path from 'node:path';
import { dossierData } from '@backend/db/index';
import { importerMercuriale, type ResumeImport } from '@backend/services/mercuriale.service';

export const EPICENTRE_EXEMPLE = 'OUAGADOUGOU';
export const ANNEE_EXEMPLE = 2026;

// Prix d'exemple (FCFA HT), à remplacer par l'édition officielle de la mercuriale
export const ARTICLES_EXEMPLE: [code: string, designation: string, unite: string, min: number, moyen: number, max: number][] = [
  ['05.10', 'Ordinateur portable (Core i5, 8 Go, 512 Go SSD)', 'Unité', 450000, 525000, 600000],
  ['06.01', 'Table de bureau en bois (160 x 80 cm)', 'Unité', 85000, 110000, 135000],
  ['07.03', 'Ciment CPJ 45 (sac de 50 kg)', 'Sac', 5500, 6000, 6750],
  ['06.05', 'Chaise visiteur rembourrée', 'Unité', 22000, 28000, 35000],
  ['05.20', 'Imprimante laser monochrome A4', 'Unité', 120000, 150000, 180000],
  ['05.30', 'Onduleur 1500 VA', 'Unité', 75000, 95000, 120000],
];

/** Partie 26 — Articles BTP d'exemple pour BOBO-DIOULASSO (prix FICTIFS de démonstration). */
export const EPICENTRE_BTP_EXEMPLE = 'BOBO-DIOULASSO';
export const ARTICLES_BTP_EXEMPLE: typeof ARTICLES_EXEMPLE = [
  ['07.03', 'Ciment CPJ 45 (sac de 50 kg)', 'Sac', 5800, 6300, 7000],
  ['07.10', 'Fer à béton HA 10 (barre de 12 m)', 'Barre', 4500, 5200, 6000],
  ['07.20', 'Sable de rivière', 'm3', 9000, 11000, 13500],
  ['07.21', 'Gravier concassé 5/15', 'm3', 18000, 21000, 25000],
  ['07.30', 'Peinture vinylique intérieure (seau de 25 kg)', 'Seau', 22000, 26000, 31000],
];

/** Écrit un CSV de mercuriale dans data/ puis l'importe (insertion ou mise à jour). */
async function importerCsv(nom: string, articles: typeof ARTICLES_EXEMPLE, epicentre: string) {
  const fichier = path.join(dossierData, nom);
  const lignes = ['Code Article;Désignation;Unité;Prix Minimum;Prix Moyen;Prix Maximum', ...articles.map((a) => a.join(';'))];
  fs.writeFileSync(fichier, '﻿' + lignes.join('\r\n') + '\r\n', 'utf8');
  const resume = await importerMercuriale(fs.readFileSync(fichier), nom, epicentre, ANNEE_EXEMPLE);
  return { fichier, resume };
}

/** Mercuriale d'exemple OUAGADOUGOU (data/mercuriale-sample.csv). */
export function importerMercurialeExemple(): Promise<{ fichier: string; resume: ResumeImport }> {
  return importerCsv('mercuriale-sample.csv', ARTICLES_EXEMPLE, EPICENTRE_EXEMPLE);
}

/** Mercuriale BTP d'exemple BOBO-DIOULASSO (data/mercuriale-btp-bobo-sample.csv). */
export function importerMercurialeBtpExemple(): Promise<{ fichier: string; resume: ResumeImport }> {
  return importerCsv('mercuriale-btp-bobo-sample.csv', ARTICLES_BTP_EXEMPLE, EPICENTRE_BTP_EXEMPLE);
}
