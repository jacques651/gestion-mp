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
  /** Partie 13.4 · Intitulés d'origine des colonnes reconnues */
  correspondance?: Correspondance;
}

// Partie 13.4 · Colonnes reconnues par synonymes (en-têtes normalisés : minuscules, sans accents ni espaces).
// On lit les intitulés tels qu'ils figurent dans la mercuriale, sans imposer nos propres noms.
type Champ = 'codeArticle' | 'designation' | 'unite' | 'prixMinimum' | 'prixMoyen' | 'prixMaximum' | 'prixUnique';
const SYNONYMES: [Champ, RegExp][] = [
  ['codeArticle', /^(codearticle|code|codes|ref|reference|references|numeroarticle|narticle|no|n|numero|num|item|codeproduit)$/],
  ['designation', /^(designation|designations|libelle|libelles|article|articles|description|intitule|produit|produits|designationdesarticles|natureduproduit|denomination)/],
  ['unite', /^(unite|unites|u|um|unitedemesure|conditionnement)$/],
  ['prixMinimum', /^(prix)?(min|minimum|minimal|plancher|bas)(fcfa|ht|cfa)?$|^prixmini/],
  ['prixMoyen', /^(prix)?(de)?(moy|moyen|moyenne|median|reference)(fcfa|ht|cfa)?$/],
  ['prixMaximum', /^(prix)?(max|maximum|maximal|plafond|haut)(fcfa|ht|cfa)?$|^prixmaxi/],
  // Une seule colonne de prix : « Prix Unitaire HT », « PU HT », « Prix »… (minimum = moyen = maximum)
  ['prixUnique', /^(prixunitaire|pu|prix|prixht|puht|prixunitaireht|prixunitairehtva|prixfcfa|prixunitairefcfa|prixhtva|montant|prixunitairehorstaxe)/],
];

/** Correspondance détectée : champ interne → intitulé d'origine de la colonne. */
export type Correspondance = Partial<Record<Champ, string>>;

/** Colonnes d'une ligne d'en-têtes (indices), ou null si ce n'est pas une ligne d'en-têtes. */
function reperer(ligne: unknown[]): { index: Partial<Record<Champ, number>>; correspondance: Correspondance } | null {
  const index: Partial<Record<Champ, number>> = {};
  const correspondance: Correspondance = {};
  ligne.forEach((c, i) => {
    const brut = String(c ?? '').trim();
    const n = normaliserEntete(brut);
    if (!n) return;
    const champ = SYNONYMES.find(([k, re]) => index[k] === undefined && re.test(n))?.[0];
    if (champ) { index[champ] = i; correspondance[champ] = brut.replace(/\s+/g, ' '); }
  });
  const prix = ['prixMinimum', 'prixMoyen', 'prixMaximum', 'prixUnique'].some((k) => index[k as Champ] !== undefined);
  return index.designation !== undefined && prix ? { index, correspondance } : null;
}

/** Ligne « Minimum | Moyen | Maximum » seule (sous-en-tête des prix, répété à chaque page du PDF). */
function estSousEntetePrix(ligne: unknown[]): boolean {
  const n = ligne.map((c) => normaliserEntete(String(c ?? ''))).filter(Boolean);
  return n.length === 3 && /^min/.test(n[0]) && /^moy/.test(n[1]) && /^max/.test(n[2]);
}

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

  // Partie 13.4 · Ligne d'en-têtes : l'une des 15 premières (le fichier peut commencer par un titre,
  // « MERCURIALE DES PRIX 2026 · OUAGADOUGOU »). Les lignes au-dessus forment le titre.
  let debut = -1;
  let rep: ReturnType<typeof reperer> = null;
  for (let i = 0; i < Math.min(15, brut.length) && !rep; i++) { rep = reperer(brut[i]); if (rep) debut = i; }
  if (!rep) {
    return {
      lignes,
      erreurs: ['Colonnes manquantes : il faut au moins une colonne de désignation et une colonne de prix (minimum, moyen, maximum, ou un seul « Prix unitaire HT »).'],
      total: 0,
    };
  }
  const titre = brut.slice(0, debut).flat().map((c) => String(c ?? '').trim()).filter(Boolean).join(' ');
  brut = brut.slice(debut);
  const { index, correspondance } = rep;
  // Partie 13.4 · En-tête de prix sur deux lignes (mercuriale officielle DGCMEF) :
  // « Prix HTVA en FCFA 2026 » puis, juste dessous, « Minimum | Moyen | Maximum ».
  // Les trois colonnes de prix commencent alors à la colonne du prix unique.
  if (index.prixUnique !== undefined && index.prixMinimum === undefined) {
    for (const ligne of brut.slice(1, 4)) {
      if (estSousEntetePrix(ligne)) {
        const p = index.prixUnique;
        index.prixMinimum = p; index.prixMoyen = p + 1; index.prixMaximum = p + 2;
        delete index.prixUnique;
        const t = correspondance.prixUnique;
        delete correspondance.prixUnique;
        correspondance.prixMinimum = `${t} · Minimum`; correspondance.prixMoyen = `${t} · Moyen`; correspondance.prixMaximum = `${t} · Maximum`;
        break;
      }
    }
  }
  // Prix manquants : repris de la colonne unique, sinon des autres colonnes de prix présentes
  const colPrix = (k: 'prixMinimum' | 'prixMoyen' | 'prixMaximum') =>
    index[k] ?? index.prixUnique ?? index.prixMoyen ?? index.prixMinimum ?? index.prixMaximum!;

  let total = 0;
  brut.slice(1).forEach((cellules, i) => {
    const numLigne = i + 2 + debut; // numéro de ligne tel que vu dans Excel (titre compris)
    const texte = (k: Champ) => (index[k] === undefined ? '' : String(cellules[index[k]!] ?? '').replace(/\s+/g, ' ').trim());
    if (cellules.every((c) => String(c ?? '').trim() === '')) return; // ligne vide ignorée
    // Ligne de chapitre ou en-tête répété (PDF de plusieurs pages) : pas de prix, ignorée sans erreur
    const prixBrut = String(cellules[colPrix('prixMoyen')] ?? '').trim();
    // Légende de page de la mercuriale officielle (« Antennes », « Epicentres », « Régions ») : ignorée
    if (/^(antennes?|epicentres?|regions?)( ?couvertes?)? ?:?$/i.test(String(cellules[0] ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim())) return;
    // Prix « nd » (non disponible) dans la mercuriale officielle : article sans prix de référence, ignoré
    if (['prixMinimum', 'prixMoyen', 'prixMaximum'].every((k) => /^(nd|n\/d|-+)?$/i.test(String(cellules[colPrix(k as 'prixMoyen')] ?? '').trim()))
      && String(cellules[colPrix('prixMoyen')] ?? '').trim()) return;
    if (reperer(cellules) || estSousEntetePrix(cellules) || (!prixBrut && cellules.filter((c) => String(c ?? '').trim()).length <= 2)) return;
    total++;

    const ligne: LigneMercurialeImport = {
      // Pas de colonne de code : code généré à partir du rang (« L12 »), stable pour un même fichier
      codeArticle: index.codeArticle === undefined ? `L${total}` : texte('codeArticle'),
      designation: texte('designation'),
      unite: texte('unite'),
      prixMinimum: lireMontant(cellules[colPrix('prixMinimum')]),
      prixMoyen: lireMontant(cellules[colPrix('prixMoyen')]),
      prixMaximum: lireMontant(cellules[colPrix('prixMaximum')]),
    };

    const problemes: string[] = [];
    if (!ligne.codeArticle) problemes.push('code article vide');
    if (!ligne.designation) problemes.push('désignation vide');
    // Unité absente (ex. durées de diffusion) : « U » par défaut plutôt qu'un rejet
    if (!ligne.unite) ligne.unite = 'U';
    for (const k of ['prixMinimum', 'prixMoyen', 'prixMaximum'] as const) {
      if (!Number.isFinite(ligne[k]) || ligne[k] < 0) problemes.push(`${k} invalide`);
    }
    if (!problemes.length && !(ligne.prixMinimum <= ligne.prixMoyen && ligne.prixMoyen <= ligne.prixMaximum)) {
      problemes.push('prix incohérents (attendu : minimum ≤ moyen ≤ maximum)');
    }
    if (problemes.length) erreurs.push(`Ligne ${numLigne} (${ligne.codeArticle || 'sans code'}) : ${problemes.join(', ')}.`);
    else lignes.push(ligne);
  });

  return { lignes, erreurs, total, titre, correspondance };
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
