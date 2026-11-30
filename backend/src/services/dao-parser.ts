// Partie 3.1 du manuel (conformité) · Lecture d'un DAO : métadonnées (expressions régulières) et tableaux (JSON OpenDataLoader)
// Fonctions pures, testables sans Java ni PDF.
import type { LigneDao, LotDao, MetadonneesDao } from '@domain/entities';
import { nettoyerTexte } from '@domain/utils/texte';

const MOIS: Record<string, number> = {
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
};
const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const deux = (n: number) => String(n).padStart(2, '0');

/** « MINISTERE DE LA SANTE » → « Ministere de la Sante » (articles et prépositions en minuscules). */
function casseTitre(s: string): string {
  const petits = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'au', 'aux', "l'", "d'"]);
  return s.toLowerCase().split(/\s+/).map((mot, i) => (i > 0 && petits.has(mot) ? mot : mot.charAt(0).toUpperCase() + mot.slice(1))).join(' ');
}

/** Coupe à « max » caractères sur une fin de mot. */
function coupeMot(t: string, max: number): string {
  if (t.length <= max) return t;
  const c = t.slice(0, max);
  const i = c.lastIndexOf(' ');
  return (i > max * 0.6 ? c.slice(0, i) : c).trim();
}

/** « 400 000 », « 400.000 », « 1 250 000,50 » → nombre (NaN si illisible). */
export function lireMontantDao(texte: string): number {
  // Partie 3.1 · « ff », « forfait », « ens » : une unité forfaitaire vaut une quantité de 1
  if (/^\s*(ff|forfait|forf\.?|ens|ensemble)\s*$/i.test(texte)) return 1;
  const s = nettoyerTexte(texte).replace(/\s+,/g, ',').replace(/[\s  ]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/** Date en français (« 15 décembre 2026 », « 15/12/2026 », « 15-12-2026 ») → AAAA-MM-JJ. */
export function lireDateFr(texte: string): string | undefined {
  const t = sansAccents(nettoyerTexte(texte).toLowerCase());
  let m = t.match(/(\d{1,2})(?:er)?\s+(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\s+(\d{4})/);
  if (m) return `${m[3]}-${deux(MOIS[m[2]])}-${deux(Number(m[1]))}`;
  m = t.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[3]}-${deux(Number(m[2]))}-${deux(Number(m[1]))}`;
  return undefined;
}

// ---------------------------------------------------------------------------------------------
// Partie 3.1 du manuel (conformité) · Extracteurs dédiés, tolérants aux variations des DAO DGCMEF
// ---------------------------------------------------------------------------------------------

// Référence : « 2026-042 », « 2026/042 », suivie éventuellement du sigle du service (« /MS/SG/DMP »)
const REF = String.raw`(\d{4}\s*[-/]\s*\d{2,5}(?:\s*[/-]\s*[A-Z][A-Z0-9]*(?:[/.-][A-Z0-9]+)*)?)`;
const NUM = String.raw`N\s*[°ºo]\.?\s*`;

/** Numéro du DAO normalisé : « AOO N°2026-042 », « DPX N°2026-015/MS/SG/DMP »… ou null. */
export function extraireNumeroDao(texte: string): string | null {
  const t = nettoyerTexte(texte).replace(/[’‘`]/g, "'");
  const normRef = (r: string) => r.replace(/\s+/g, '').replace(/^(\d{4})[-/]/, '$1-');
  const prefixeDe = (type: string) => {
    const x = sansAccents(type.toLowerCase());
    if (/demande|dpx/.test(x)) return 'DPX';
    if (/restreint|aor/.test(x)) return 'AOR';
    if (/international|aoi/.test(x)) return 'AOI';
    if (/ouvert|aoo|appel/.test(x)) return 'AOO';
    return 'DAO';
  };
  // Ordre : du plus explicite au plus générique
  const motifs: { re: RegExp; type: (m: RegExpMatchArray) => string }[] = [
    // « AOO N°2026-042 », « AOR n° 2026/042 », « DPX N° 2026-015 »
    { re: new RegExp(String.raw`\b(AOO|AOR|AOI|DPX)\s*${NUM}${REF}`, 'i'), type: (m) => m[1] },
    // « Appel d'Offres Ouvert N° 2026-042 », « Demande de prix n°2026-015 »
    { re: new RegExp(String.raw`(Appel\s+d'\s*Offres?(?:\s+(?:Ouvert|Restreint|International))?|Demande\s+de\s+prix)[^\n]{0,40}?${NUM}${REF}`, 'i'), type: (m) => m[1] },
    // Partie 3.1 · « Demande de Prix N° : » puis la référence à la ligne suivante (DAO Word)
    { re: new RegExp(String.raw`(Appel\s+d'\s*Offres?(?:\s+(?:Ouvert|Restreint|International))?|Demande\s+de\s+prix)\s*${NUM}\s*:?\s*\n\s*${REF}`, 'i'), type: (m) => m[1] },
    // « N° DAO : 2026-042 », « DAO N° 2026-042 »
    { re: new RegExp(String.raw`(?:${NUM}D\.?A\.?O\.?|\bD\.?A\.?O\.?\s*${NUM})\s*:?\s*${REF}`, 'i'), type: () => 'DAO' },
    // « Référence : AOO/2026/042 », « Réf. : 2026-042 »
    { re: new RegExp(String.raw`(?:R[ée]f[ée]rence|R[ée]f\.)\s*:?\s*(?:(AOO|AOR|AOI|DPX)\s*[/\s-]\s*)?${REF}`, 'i'), type: (m) => m[1] ?? 'DAO' },
  ];
  for (const { re, type } of motifs) {
    const m = t.match(re);
    if (m) return `${prefixeDe(type(m))} N°${normRef(m[m.length - 1])}`;
  }
  return null;
}

/** Heure « 10h00 », « 10 h », « 10 heures 30 », « 10:00 » → « HH:MM ». */
function lireHeure(texte: string): string | undefined {
  const h = texte.match(/\b([01]?\d|2[0-3])\s*(?:h|heures?|:)\s*([0-5]\d)?\b/i);
  return h ? `${deux(Number(h[1]))}:${h[2] ?? '00'}` : undefined;
}

/** Date limite de dépôt (AAAA-MM-JJ) et heure éventuelle, ou null. */
export function extraireDateLimite(texte: string): { date: string; heure?: string } | null {
  texte = nettoyerTexte(texte);
  // Contexte : « Date limite (de dépôt) : … », « au plus tard le … », « dépôt/remise des offres … le … »
  const contextes = [
    /date\s+limite[^\n:]{0,60}?(?::|\bes?t\b|\bfix[ée]e?\b|\ble\b|\s)\s*([^\n]{0,100})/i,
    /au\s+plus\s+tard\s+(?:le\s+)?([^\n]{0,100})/i,
    /(?:d[ée]p[ôo]t|remise)\s+des\s+(?:offres|plis|soumissions)[^\n]{0,80}?\ble\s+([^\n]{0,100})/i,
    /\bLe\s+(\d{1,2}(?:er)?\s+[A-Za-zéûÉÛ]+\s+\d{4}[^\n]{0,40})/,
  ];
  for (const re of contextes) {
    const m = texte.match(re);
    const date = m && lireDateFr(m[1]);
    if (date) return { date, heure: lireHeure(m[1].slice(m[1].search(/\d{4}/) + 4)) };
  }
  return null;
}

/** Montant de la garantie / caution de soumission (FCFA), ou null. */
export function extraireCaution(texte: string): number | null {
  texte = nettoyerTexte(texte);
  // Montant en chiffres, éventuellement entre parenthèses après sa forme en lettres
  const MONTANT = String.raw`\(?\s*(\d{1,3}(?:[\s  .]\d{3})+|\d+)(?:,\d+)?\s*\)?\s*(?:F\.?\s*CFA|FCFA|francs?(?:\s+CFA)?)`;
  const motifs = [
    // « Montant de la caution : 400 000 FCFA », « garantie de soumission d'un montant de … »
    new RegExp(String.raw`(?:garantie|caution)(?:\s+de\s+soumission)?[^\n]{0,160}?${MONTANT}`, 'i'),
    new RegExp(String.raw`montant\s+de\s+la\s+(?:garantie|caution)[^\n]{0,160}?${MONTANT}`, 'i'),
  ];
  for (const re of motifs) {
    const m = texte.match(re);
    if (m) {
      const v = lireMontantDao(m[1]);
      if (Number.isFinite(v) && v > 0) return v;
    }
  }
  return null;
}

/** Métadonnées principales du DAO, repérées par expressions régulières dans le texte. */
export function extraireMetadonnees(texte: string): MetadonneesDao {
  // Partie 3.1 : nettoyer avant les expressions régulières et les limites de longueur des champs.
  texte = nettoyerTexte(texte);
  const m: MetadonneesDao = {};
  const lignes = texte.split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim()).filter(Boolean);

  // Numéro du DAO
  const num = extraireNumeroDao(texte);
  if (num) m.numeroDao = num;

  // Autorité contractante : mention explicite, sinon 1re ligne en majuscules d'une institution publique
  const explicite = texte.match(/Autorit[ée]\s+contractante\s*:\s*([^\n]+)/i);
  if (explicite) {
    // Paragraphe fusionné : on s'arrête au libellé suivant, puis à 255 caractères au plus
    const a = explicite[1];
    const fin = a.search(/\s(?:Objet|Date\s+limite|Montant|Caution|Garantie|Financement|Lieu|Adresse|T[ée]l[ée]phone|R[ée]f[ée]rence|PRM|Personne\s+responsable)\b/i);
    m.autorite = coupeMot((fin > 0 ? a.slice(0, fin) : a).trim().replace(/[.;,]$/, ''), 255);
  }
  else {
    const inst = lignes.find((l) => /^(MINIST[EÈ]RE|COMMUNE|MAIRIE|R[ÉE]GION|AGENCE|SOCI[ÉE]T[ÉE]|OFFICE|UNIVERSIT[ÉE]|CENTRE HOSPITALIER|CHU|CAISSE|FONDS|INSTITUT|DIRECTION G[ÉE]N[ÉE]RALE|PR[ÉE]SIDENCE|ASSEMBL[ÉE]E)/.test(sansAccents(l).toUpperCase())
      && l === l.toUpperCase());
    if (inst) m.autorite = casseTitre(inst);
    else {
      // Texte fusionné en un seul paragraphe : suite de mots EN MAJUSCULES commençant par une institution
      const bloc = texte.match(/(?:MINIST[EÈ]RE|COMMUNE|MAIRIE|R[ÉE]GION|AGENCE|SOCI[ÉE]T[ÉE]|OFFICE|UNIVERSIT[ÉE]|CENTRE HOSPITALIER|CAISSE|FONDS|INSTITUT|PR[ÉE]SIDENCE|ASSEMBL[ÉE]E)(?:[\s'’-]+[A-ZÉÈÊÀÂÔÛÇ']+(?=[\s'’-]|$))+/);
      if (bloc) m.autorite = casseTitre(bloc[0].replace(/\s+/g, ' ').trim());
    }
  }

  // Objet du marché · les lignes de modèle à compléter (« [insérer…] », « ____ ») sont ignorées
  const aCompleter = (l: string) => /\[ins[ée]rer|_{3,}|…{2,}|\.{4,}/i.test(l);
  for (const objet of texte.matchAll(/Objet(?:\s+du\s+march[ée])?\s*:\s*([^\n]+)/gi)) {
    if (aCompleter(objet[1])) continue;
    const fin = objet[1].search(/\s(?:Date\s+limite|Montant|Caution|Garantie|Financement|Lieu|D[ée]lai|Autorit[ée]|R[ée]f[ée]rence|N°|PRM|Personne\s+responsable)\b/i);
    m.objet = coupeMot((fin > 0 ? objet[1].slice(0, fin) : objet[1]).trim().replace(/[.;,]$/, ''), 500);
    break;
  }
  if (!m.objet) {
    // Intitulé de page de garde : « … POUR LES TRAVAUX DE CONSTRUCTION … »
    const pour = texte.match(/\bPOUR\s+(?:LES\s+|LA\s+|L['’])?((?:TRAVAUX|FOURNITURE|ACQUISITION|PRESTATIONS?|R[ÉE]ALISATION|CONSTRUCTION|SERVICES?)[^\n]{5,})/);
    if (pour) m.objet = coupeMot(casseTitre(pour[1].trim()).replace(/^./, (c) => c.toUpperCase()), 500);
  }

  // Partie 3.1 : la PRM explicitement nommée est conservée comme les autres métadonnées.
  const prm = texte.match(/(?:Personne\s+responsable\s+(?:des\s+march[ée]s|de\s+la\s+commande\s+publique)(?:\s*\((?:PRM|PRCP)\))?|\bPRM|\bPRCP)\s*:\s*([^\n]+)/i);
  if (prm && !aCompleter(prm[1].slice(0, 40))) {
    const fin = prm[1].search(/\s(?:Objet|Date\s+limite|Montant|Caution|Garantie|Autorit[ée]|Financement|Adresse|T[ée]l[ée]phone)\b/i);
    m.nomPrm = coupeMot((fin > 0 ? prm[1].slice(0, fin) : prm[1]).trim(), 255);
  }

  // Date limite de dépôt (et heure)
  const dl = extraireDateLimite(texte);
  if (dl) { m.dateLimite = dl.date; if (dl.heure) m.heureLimite = dl.heure; }

  // Montant de la garantie / caution de soumission
  const caution = extraireCaution(texte);
  if (caution !== null) m.caution = caution;

  // Partie 3.1 · Source de financement (première mention explicite)
  const src = texte.match(/Source\s+de\s+financement(?:\s+des\s+march[ée]s)?\s*:\s*([^\n;]+)/i);
  if (src && !/enveloppe|lot\s*\d/i.test(src[1]) && !aCompleter(src[1])) m.sourceFinancement = coupeMot(src[1].trim().replace(/[.;,]$/, ''), 255);

  const lots = extraireLots(texte);
  // Planning · Délai d'exécution : par lot si le DAO le précise, sinon commun à tous les lots
  const delais = extraireDelais(texte);
  for (const l of lots) { const d = delais.parLot.get(l.numero) ?? delais.global; if (d) l.delaiJours = d; }
  if (lots.length) m.lots = lots;
  if (delais.global) m.delaiJours = delais.global;
  else if (!lots.length && delais.parLot.size) m.delaiJours = [...delais.parLot.values()][0];
  return m;
}

/**
 * Planning · Délais d'exécution : « délai d'exécution de quatre-vingt-dix (90) jours pour les lots 1 et 2 et trente (30) jours
 * pour le lot 3 », « délai d'exécution : 3 mois ». Les modèles à compléter (« ____ jours », « [insérer…] ») sont ignorés.
 */
export function extraireDelais(texte: string): { global?: number; parLot: Map<number, number> } {
  const parLot = new Map<number, number>();
  let global: number | undefined;
  for (const phrase of nettoyerTexte(texte).matchAll(/d[ée]lai\s+d.\s*ex[ée]cution[^\n]{0,260}/gi)) {
    const p = phrase[0];
    if (/\[|_{3,}|…{2,}|\.{5,}|minimum|variante|rapport[ée]/i.test(p.slice(0, 80))) continue;
    for (const d of p.matchAll(/(?:\((\d{1,4})\)|\b(\d{1,4}))\s*(jours?|mois|semaines?)(?:\s+calendaires?)?(?:\s+pour\s+(?:les?\s+)?lots?\s*((?:\d+\s*(?:,|et|&)?\s*)+))?/gi)) {
      const n = Number(d[1] ?? d[2]);
      const jours = /mois/i.test(d[3]) ? n * 30 : /semaine/i.test(d[3]) ? n * 7 : n;
      if (!(jours > 0 && jours <= 3650)) continue;
      const numeros = (d[4]?.match(/\d+/g) ?? []).map(Number);
      if (numeros.length) for (const k of numeros) { if (!parLot.has(k)) parLot.set(k, jours); }
      else if (global === undefined) global = jours;
    }
    if (global !== undefined || parLot.size) break;
  }
  return { global, parLot };
}

const chiffres = (s: string) => lireMontantDao(s.replace(/[^\d\s  .]/g, '').trim());

/**
 * Partie 3.1 · Lots du DAO : intitulé (« Lot 1 : Construction… »), enveloppe prévisionnelle HT et TTC,
 * source de financement et caution de chaque lot. Les montants sont lus en chiffres, entre parenthèses.
 */
export function extraireLots(texte: string): LotDao[] {
  texte = nettoyerTexte(texte);
  const lots = new Map<number, LotDao>();
  const lot = (n: number) => lots.get(n) ?? (lots.set(n, { numero: n }), lots.get(n)!);
  // Enveloppe : « Lot 1 : enveloppe prévisionnelle : … (25 423 729) F CFA HTVA ; soit … (30 000 000) F CFA TTC ; source de financement : … »
  for (const e of texte.matchAll(/Lot\s*(\d{1,2})\s*:\s*(?:enveloppe|montant)\s+pr[ée]visionnel(?:le)?\s*:([^\n]*?)(?=-?\s*Lot\s*\d{1,2}\s*:|\n|$)/gi)) {
    const l = lot(Number(e[1]));
    const corps = e[2];
    const ht = corps.match(/\(([\d\s  .]+)\)[^()]*?HT/i);
    const ttc = corps.match(/\(([\d\s  .]+)\)[^()]*?TTC/i);
    if (ht && l.montantHT === undefined) l.montantHT = chiffres(ht[1]);
    if (ttc && l.montantTTC === undefined) l.montantTTC = chiffres(ttc[1]);
    const s = corps.match(/source\s+de\s+financement\s*:\s*([^;\n]+)/i);
    if (s && !l.source) l.source = s[1].trim().replace(/[.;,]$/, '');
  }
  // Caution par lot : « Lot 1 : huit cent mille (800 000) F CFA » ou « (800 000) FCFA pour le lot 1 »
  const zoneCaution = texte.match(/(?:garantie|caution)[^\n]{0,40}soumission[^\n]*/gi) ?? [];
  for (const z of zoneCaution) {
    for (const c of z.matchAll(/Lot\s*(\d{1,2})\s*:[^();]*\(([\d\s  .]+)\)\s*F\.?\s*CFA/gi)) if (lot(Number(c[1])).caution === undefined) lot(Number(c[1])).caution = chiffres(c[2]);
    for (const c of z.matchAll(/\(([\d\s  .]+)\)\s*F\.?\s*CFA\s*pour\s+le\s+lot\s*(\d{1,2})/gi)) if (lot(Number(c[2])).caution === undefined) lot(Number(c[2])).caution = chiffres(c[1]);
  }
  // Intitulé : première ligne « Lot N : texte » qui n'est pas une enveloppe ni un montant
  for (const i of texte.matchAll(/^\s*-?\s*Lot\s*(\d{1,2})\s*:\s*([^\n]{5,})$/gim)) {
    const t = i[2].trim();
    if (/enveloppe|pr[ée]visionnel|\(\d{1,3}[\s  .]\d{3}|F\.?\s*CFA/i.test(t)) continue;
    const l = lots.get(Number(i[1]));
    if (l && !l.intitule) l.intitule = coupeMot(t.replace(/\s*[;.]$/, ''), 255);
  }
  return [...lots.values()].filter((l) => l.montantHT !== undefined || l.caution !== undefined).sort((a, b) => a.numero - b.numero);
}

// ---------------------------------------------------------------------------------------------
// Tableaux : JSON OpenDataLoader → lignes { designation, unite, quantite }
// ---------------------------------------------------------------------------------------------
type Noeud = { type?: string; content?: string; kids?: Noeud[]; rows?: { cells: Noeud[] }[]; [k: string]: unknown };

export function trouverTableaux(n: unknown, acc: Noeud[] = []): Noeud[] {
  if (Array.isArray(n)) n.forEach((x) => trouverTableaux(x, acc));
  else if (n && typeof n === 'object') {
    const o = n as Noeud;
    if (o.type === 'table') acc.push(o);
    else Object.values(o).forEach((v) => trouverTableaux(v, acc));
  }
  return acc;
}

function texteCellule(n: Noeud): string {
  const propre = typeof n.content === 'string' ? n.content : '';
  const enfants = (n.kids ?? []).map(texteCellule).filter(Boolean).join(' ');
  return nettoyerTexte([propre, enfants].filter(Boolean).join(' ')).replace(/\s+/g, ' ').trim();
}

const normaliser = (s: string) => sansAccents(s.toLowerCase()).replace(/[^a-z0-9]/g, '');

/** Partie 3.1 du manuel (conformité) · Repère les colonnes N°, Désignation, Unité, Quantité (synonymes courants des DQE). */
function colonnes(entete: string[]) {
  const idx = (motifs: RegExp, exclure: number[] = []) => entete.findIndex((c, i) => !exclure.includes(i) && motifs.test(normaliser(c)));
  const numero = idx(/^(n|no|num|numero|item|ordre|rang|ref|reference)$/);
  const quantite = idx(/^(quantite|qte|qt|qtes|quantites|nombre|nbre|nb|nbr)$|quantit|^qte|^nombre/, [numero]);
  const designation = idx(/designation|libelle|description|article|prestation|fourniture|intitule|denomination|nature|objet|element|produit|materiel|travaux|service/, [numero, quantite]);
  const unite = idx(/^(unite|u|um|unites|uniteme|conditionnement|udm)$|^unite/, [numero, quantite, designation]);
  return { numero, designation, unite, quantite };
}

/** Colonnes devinées d'après le contenu, quand l'en-tête ne nomme ni désignation ni quantité. */
function colonnesParContenu(corps: string[][]) {
  if (corps.length < 2) return { numero: -1, designation: -1, unite: -1, quantite: -1 };
  const nb = Math.max(0, ...corps.map((l) => l.length));
  // Quantité plausible : nombre simple (« 12 », « 2,5 »), sans espaces internes (exclut téléphones et montants)
  const tauxNumerique = (j: number) => corps.filter((l) => /^\d{1,6}([.,]\d+)?$/.test((l[j] ?? '').trim())).length / corps.length;
  const longueurTexte = (j: number) => corps.reduce((s, l) => s + (/[a-z]{3,}/i.test(l[j] ?? '') ? (l[j] ?? '').length : 0), 0);
  const cols = Array.from({ length: nb }, (_, j) => j);
  const designation = cols.reduce((best, j) => (longueurTexte(j) > longueurTexte(best) ? j : best), 0);
  // Quantité : 1re colonne majoritairement numérique après la désignation (les suivantes sont souvent des prix)
  const quantite = cols.find((j) => j > designation && tauxNumerique(j) >= 0.8) ?? -1;
  return { numero: designation > 0 && tauxNumerique(0) >= 0.8 ? 0 : -1, designation, unite: -1, quantite };
}

// ---------------------------------------------------------------------------------------------
// Partie 3.1 du manuel (conformité) · Filtrage des faux positifs (références, numéros, dates)
// ---------------------------------------------------------------------------------------------

/** Début typique d'une référence administrative et non d'un article. */
const REFERENCE = /^(?:march[ée]|contrat|convention|lettre\s+de\s+commande|bon\s+de\s+commande|avis|dao|aao|ami|aoo|aor|aoi|dpx|r[ée]f(?:[ée]rence)?\.?)(?![\p{L}])|^n\s*[°ºo](?![\p{L}])|^[A-Z]{2,}[-/]\S*\d/iu;

/** Vrai si la désignation ressemble à un article (et non à une référence, un numéro ou un symbole). */
export function estLigneValide(ligne: Pick<LigneDao, 'designation'>): boolean {
  const d = ligne.designation.replace(/\s+/g, ' ').trim();
  if (REFERENCE.test(d)) return false;
  const lettres = (d.match(/\p{L}/gu) ?? []).length;
  const chiffres = (d.match(/\d/g) ?? []).length;
  // Moins de 5 caractères utiles (lettres ou chiffres)
  if (lettres + chiffres < 5) return false;
  // Uniquement des chiffres ou des symboles
  if (lettres === 0) return false;
  // Plus de 50 % de chiffres parmi les caractères utiles
  if (chiffres / (lettres + chiffres) > 0.5) return false;
  return true;
}

/** Cellule de quantité : nombre simple ou avec séparateur de milliers, jamais une date ni une référence. */
function estQuantite(cellule: string): boolean {
  const c = cellule.trim().replace(/\s+,/g, ',');
  if (/^(ff|forfait|forf\.?|ens|ensemble)$/i.test(c)) return true;
  if (/\d+\s*[/-]\s*\d+/.test(c)) return false; // date (15/12/2026) ou référence (00/02)
  return /^\d{1,3}(?:[\s  .]\d{3})+(?:,\d+)?$|^\d+(?:[.,]\d+)?$/.test(c);
}

/** Lignes d'un tableau de DQE ; null si ce n'est pas un tableau de quantités. Ne lève jamais d'exception. */
export function lignesDuTableau(t: Noeud): LigneDao[] | null {
  const lignes = (Array.isArray(t.rows) ? t.rows : []).map((r) => (Array.isArray(r?.cells) ? r.cells : []).map(texteCellule));
  if (lignes.length < 2) return null;
  // En-tête : 1re ou 2e ligne (la 1re est parfois un titre fusionné, « LOT 1 · Fournitures »)
  let debut = 1;
  let c = colonnes(lignes[0]);
  if ((c.designation < 0 || c.quantite < 0) && lignes.length > 2) {
    const c2 = colonnes(lignes[1]);
    if (c2.designation >= 0 && c2.quantite >= 0) { c = c2; debut = 2; }
  }
  if (c.designation < 0 || c.quantite < 0) {
    // Dernier recours : deviner d'après le contenu (au moins 2 lignes de données exploitables)
    const devine = colonnesParContenu(lignes.slice(1));
    if (devine.quantite < 0) return null;
    c = devine;
  }

  // Contrôle des colonnes sur les lignes de données (hors totaux et lignes vides)
  const donnees = lignes.slice(debut).filter((l) => (l[c.designation] ?? '').trim() && !/^(total|sous[- ]?total|montant)/i.test((l[c.designation] ?? '').trim()));
  if (!donnees.length) return null;
  const part = (f: (l: string[]) => boolean) => donnees.filter(f).length / donnees.length;
  // Désignation majoritairement textuelle, quantité majoritairement numérique : sinon le tableau est ignoré
  if (part((l) => estLigneValide({ designation: l[c.designation] ?? '' })) < 0.6) return null;
  // Étape 2 · Les titres de chapitre (sans quantité ni unité, ou cellule fusionnée) ne comptent pas dans le contrôle
  const titre = (l: string[]) => !(l[c.quantite] ?? '').trim() || (l[c.quantite] ?? '') === (l[c.designation] ?? '');
  const mesurables = donnees.filter((l) => !titre(l) || (c.unite >= 0 && (l[c.unite] ?? '').trim() && (l[c.unite] ?? '') !== (l[c.designation] ?? '')));
  if (!mesurables.length || mesurables.filter((l) => estQuantite(l[c.quantite] ?? '')).length / mesurables.length < 0.6) return null;

  // Étape 2 · Lignes sans quantité = titres de chapitre (« 0 · Travaux préparatoires », cellule fusionnée « I-TERRASSEMENT… »)
  // ou de sous-chapitre (numéro « 7.1 », ou titre sans numéro dans un chapitre ouvert). Une ligne « SOUS TOTAL » ferme
  // le sous-chapitre ouvert, sinon le chapitre ; son numéro (« SOUS TOTAL IV ») complète un chapitre resté sans numéro.
  type Titre = { texte: string };
  let chapitre: Titre | null = null;
  let sousChapitre: Titre | null = null;
  const ROMAIN = /^[IVXLC]+\b/;
  const brutes = lignes.slice(debut).flatMap((l) => {
    const designation = (l[c.designation] ?? '').replace(/\s+/g, ' ').trim();
    const numero = c.numero >= 0 ? (l[c.numero] ?? '').replace(/\s+/g, ' ').trim() : '';
    if (/^(total|sous[- ]?total|montant)/i.test(designation)) {
      // Ligne de total : ferme le chapitre comme un sous-total, jamais une ligne de quantités
      if (!/^sous[- ]?total/i.test(designation)) return [];
    } else if (estQuantite(l[c.quantite] ?? '')) {
      return [{ numero: numero || undefined, designation, unite: c.unite >= 0 ? l[c.unite] ?? '' : '', quantite: lireMontantDao(l[c.quantite] ?? ''), chapitre, sousChapitre }];
    }
    if (!designation) return [];
    const st = designation.match(/^sous[- ]?total\s*(.*)$/i);
    if (st) {
      const ref = st[1].trim().toUpperCase();
      // « Sous-total VII-1 » ferme le sous-chapitre ; « Sous-total VII » (ou sans sous-chapitre ouvert) ferme le chapitre
      if (sousChapitre && /[-.]\s*\d+$/.test(ref)) sousChapitre = null;
      else {
        sousChapitre = null;
        if (chapitre && ref && !chapitre.texte.toUpperCase().startsWith(ref.split(/[\s-]/)[0])) chapitre.texte = `${ref} · ${chapitre.texte}`;
        chapitre = null;
      }
      return [];
    }
    if (/^(total|montant|tva)/i.test(designation)) return [];
    const titre = !numero || numero === designation ? designation : `${numero} · ${designation}`;
    const numerote = /^\d+$/.test(numero) || ROMAIN.test(numero) || ROMAIN.test(designation) || /^\d+\s*[-.·]/.test(designation);
    if (/^\d+\.\d+$/.test(numero)) sousChapitre = { texte: titre };
    // Titre sans numéro dans un chapitre ouvert (« Fourniture et pose y compris sujétions ») : simple note, ignorée
    else if (!numerote && chapitre) return [];
    else { chapitre = { texte: titre }; sousChapitre = null; }
    return [];
  });
  const resultat = brutes
    .map(({ chapitre: ch, sousChapitre: sc, ...l }) => ({ ...l, ...(ch ? { chapitre: ch.texte } : {}), ...(sc ? { sousChapitre: sc.texte } : {}) }))
    .filter((l) => Number.isFinite(l.quantite) && l.quantite > 0 && estLigneValide(l));
  // Moins de 2 vraies lignes : pas de tableau de quantités exploitable
  return resultat.length >= 2 ? resultat : null;
}
