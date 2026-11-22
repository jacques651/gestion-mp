// Partie 13.4 · Lecture d'un fichier de mercuriale (XLSX ou CSV) en lignes validées
// Fonctions pures (sauf lecture XLSX) : une ligne invalide est sautée et signalée, jamais d'exception.
import ExcelJS from 'exceljs';

export interface LigneMercurialeImport {
  codeArticle: string;
  designation: string;
  unite: string;
  prixMinimum: number;
  prixMoyen: number;
  prixMaximum: number;
}

export interface ResultatLecture {
  lignes: LigneMercurialeImport[];
  erreurs: string[];
  total: number;
  /** Partie 13.4 · Texte des lignes de titre situées au-dessus des en-têtes (année, épicentre…) */
  titre?: string;
}

// Colonnes attendues (en-têtes normalisés : minuscules, sans accents ni espaces)
const COLONNES = {
  codeArticle: 'codearticle',
  designation: 'designation',
  unite: 'unite',
  prixMinimum: 'prixminimum',
  prixMoyen: 'prixmoyen',
  prixMaximum: 'prixmaximum',
} as const;

/** "Prix Moyen", "PRIX_MOYEN", "prix moyen " → "prixmoyen" */
export function normaliserEntete(texte: string): string {
  return texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Montant au format français ou anglais : "625 000", "625000,50", "625,000.50" → nombre (NaN si invalide). */
export function lireMontant(valeur: unknown): number {
  if (typeof valeur === 'number') return valeur;
  if (typeof valeur !== 'string') return NaN;
  let s = valeur.replace(/[\s  ]/g, '').replace(/fcfa|f$/i, '');
  if (s === '') return NaN;
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/** Transforme un tableau de lignes brutes (1re ligne = en-têtes) en lignes validées. */
export function analyserTableau(brut: unknown[][]): ResultatLecture {
  const erreurs: string[] = [];
  const lignes: LigneMercurialeImport[] = [];
  if (brut.length === 0) return { lignes, erreurs: ['Fichier vide.'], total: 0 };

  // Partie 13.4 · Ligne d'en-têtes : la 1re ligne, ou l'une des 10 premières si le fichier commence par un titre
  // (« MERCURIALE DES PRIX 2026 · OUAGADOUGOU »). Les lignes au-dessus forment le titre.
  const estEntete = (l: unknown[]) => l.some((c) => normaliserEntete(String(c ?? '')) === COLONNES.codeArticle);
  const debut = Math.max(0, brut.slice(0, 10).findIndex(estEntete));
  const titre = brut.slice(0, debut).flat().map((c) => String(c ?? '').trim()).filter(Boolean).join(' ');
  brut = brut.slice(debut);

  // Repérage des colonnes
  const entetes = brut[0].map((c) => normaliserEntete(String(c ?? '')));
  const index = {} as Record<keyof typeof COLONNES, number>;
  const manquantes: string[] = [];
  for (const [cle, nom] of Object.entries(COLONNES) as [keyof typeof COLONNES, string][]) {
    index[cle] = entetes.indexOf(nom);
    if (index[cle] === -1) manquantes.push(nom);
  }
  if (manquantes.length) {
    return {
      lignes,
      erreurs: [`Colonnes manquantes : ${manquantes.join(', ')}. Attendu : Code Article, Désignation, Unité, Prix Minimum, Prix Moyen, Prix Maximum.`],
      total: 0,
    };
  }

  let total = 0;
  brut.slice(1).forEach((cellules, i) => {
    const numLigne = i + 2 + debut; // numéro de ligne tel que vu dans Excel (titre compris)
    const texte = (k: keyof typeof COLONNES) => String(cellules[index[k]] ?? '').trim();
    if (cellules.every((c) => String(c ?? '').trim() === '')) return; // ligne vide ignorée
    total++;

    const ligne: LigneMercurialeImport = {
      codeArticle: texte('codeArticle'),
      designation: texte('designation'),
      unite: texte('unite'),
      prixMinimum: lireMontant(cellules[index.prixMinimum]),
      prixMoyen: lireMontant(cellules[index.prixMoyen]),
      prixMaximum: lireMontant(cellules[index.prixMaximum]),
    };

    const problemes: string[] = [];
    if (!ligne.codeArticle) problemes.push('code article vide');
    if (!ligne.designation) problemes.push('désignation vide');
    if (!ligne.unite) problemes.push('unité vide');
    for (const k of ['prixMinimum', 'prixMoyen', 'prixMaximum'] as const) {
      if (!Number.isFinite(ligne[k]) || ligne[k] < 0) problemes.push(`${k} invalide`);
    }
    if (!problemes.length && !(ligne.prixMinimum <= ligne.prixMoyen && ligne.prixMoyen <= ligne.prixMaximum)) {
      problemes.push('prix incohérents (attendu : minimum ≤ moyen ≤ maximum)');
    }
    if (problemes.length) erreurs.push(`Ligne ${numLigne} (${ligne.codeArticle || 'sans code'}) : ${problemes.join(', ')}.`);
    else lignes.push(ligne);
  });

  return { lignes, erreurs, total, titre };
}

/** CSV simple : séparateur ; ou , détecté sur l'en-tête, guillemets gérés, BOM retiré. */
export function lireCsv(contenu: string): unknown[][] {
  const texte = contenu.replace(/^﻿/, '');
  const premiere = texte.split(/\r?\n/, 1)[0] ?? '';
  const sep = (premiere.match(/;/g)?.length ?? 0) >= (premiere.match(/,/g)?.length ?? 0) ? ';' : ',';
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = '';
  let guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') guillemets = false;
      else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(champ); lignes.push(ligne); ligne = []; champ = '';
    } else champ += c;
  }
  if (champ !== '' || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes;
}

/** XLSX : première feuille, valeurs calculées (formules → résultat). */
export async function lireXlsx(tampon: Buffer): Promise<unknown[][]> {
  const classeur = new ExcelJS.Workbook();
  await classeur.xlsx.load(tampon as unknown as ArrayBuffer);
  const feuille = classeur.worksheets[0];
  if (!feuille) return [];
  const lignes: unknown[][] = [];
  feuille.eachRow({ includeEmpty: false }, (row) => {
    const valeurs: unknown[] = [];
    for (let c = 1; c <= row.cellCount; c++) {
      const v = row.getCell(c).value as unknown;
      // Cellule formule / texte riche → valeur simple
      if (v && typeof v === 'object') {
        const o = v as { result?: unknown; richText?: { text: string }[]; text?: string };
        valeurs.push(o.result ?? o.richText?.map((r) => r.text).join('') ?? o.text ?? '');
      } else valeurs.push(v ?? '');
    }
    lignes.push(valeurs);
  });
  return lignes;
}
