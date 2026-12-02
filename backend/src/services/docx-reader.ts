// Partie 3.1 du manuel (conformité) · Lecture d'un DAO au format Word (.docx), sans Java ni OCR
// Le .docx est une archive ZIP : word/document.xml contient paragraphes et tableaux, dans l'ordre du document.
// Résultat au même format que la conversion OpenDataLoader des PDF : texte (une ligne par paragraphe)
// et tableaux { type: 'table', rows: [{ cells: [{ content }] }] }, pour réutiliser le même analyseur.
import JSZip from 'jszip';

export interface DocxLu {
  texte: string;
  tableaux: { type: 'table'; rows: { cells: { content: string }[] }[] }[];
}

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decoder = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|#(\d+)|#x([0-9a-f]+));/gi, (e, nom: string, dec?: string, hex?: string) =>
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITES[nom.toLowerCase()] ?? e);

/** Texte d'un fragment XML Word : runs <w:t>, tabulations et retours à la ligne. */
function texteXml(xml: string): string {
  return decoder(xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g, '\u0000$1\u0000')
    .split('\u0000').filter((_, i) => i % 2 === 1).join(''));
}

/** Numérotation automatique Word (listes « a) », « 1. », puces) : calculée dans l'ordre du document, si demandée. */
type Numeroteur = (p: string) => string;

/** Paragraphes d'un fragment (un par <w:p>), sans les lignes vides ; avec la numérotation Word si un numéroteur est fourni. */
function paragraphes(xml: string, numeroter?: Numeroteur): string[] {
  return (xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? []).map((p) => {
    const t = texteXml(p).replace(/[ \t ]+/g, ' ').trim();
    if (!t || !numeroter) return t;
    // Alinéa en retrait (tabulation en tête, sans numéro) : marqué d'un cadratin pour le reproduire à l'impression
    const n = numeroter(p);
    const retrait = Number(p.match(/<w:pPr>[\s\S]*?<w:ind [^>]*w:(?:left|start)="(\d+)"/)?.[1] ?? 0);
    return n ? `${n}${t}` : /^\t/.test(texteXml(p)) || retrait >= 360 ? `\u2003${t}` : t;
  }).filter(Boolean);
}

const LETTRES = 'abcdefghijklmnopqrstuvwxyz';
const ROMAINS: [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
const romain = (n: number) => { let s = ''; let k = n; for (const [v, r] of ROMAINS) while (k >= v) { s += r; k -= v; } return s; };
const libelleNiveau = (fmt: string, n: number) => (fmt === 'lowerLetter' ? LETTRES[(n - 1) % 26] : fmt === 'upperLetter' ? LETTRES[(n - 1) % 26].toUpperCase()
  : fmt === 'lowerRoman' ? romain(n) : fmt === 'upperRoman' ? romain(n).toUpperCase() : String(n));

/**
 * Numéroteur d'après word/numbering.xml : chaque paragraphe à <w:numPr> (direct ou par son style) reçoit son libellé
 * (« a) », « 1. », « - » pour une puce). Les compteurs suivent l'ordre du document, par liste (numId) et par niveau.
 */
function numeroteur(numbering: string | undefined, styles: string | undefined): Numeroteur {
  if (!numbering) return () => '';
  type Niveau = { fmt: string; texte: string; debut: number };
  const niveaux = new Map<string, Map<number, Niveau>>();
  for (const a of numbering.match(/<w:abstractNum [\s\S]*?<\/w:abstractNum>/g) ?? []) {
    const id = a.match(/w:abstractNumId="(\d+)"/)?.[1];
    if (!id) continue;
    const m = new Map<number, Niveau>();
    for (const l of a.match(/<w:lvl [\s\S]*?<\/w:lvl>/g) ?? []) {
      m.set(Number(l.match(/w:ilvl="(\d+)"/)?.[1] ?? 0), { fmt: l.match(/<w:numFmt w:val="(\w+)"/)?.[1] ?? 'decimal', texte: decoder(l.match(/<w:lvlText w:val="([^"]*)"/)?.[1] ?? ''), debut: Number(l.match(/<w:start w:val="(\d+)"/)?.[1] ?? 1) });
    }
    niveaux.set(id, m);
  }
  const abstraits = new Map<string, string>();
  for (const n of numbering.match(/<w:num w:numId="\d+"[\s\S]*?<\/w:num>/g) ?? []) abstraits.set(n.match(/w:numId="(\d+)"/)![1], n.match(/<w:abstractNumId w:val="(\d+)"/)?.[1] ?? '');
  const parStyle = new Map<string, { numId: string; ilvl: number }>();
  for (const st of styles?.match(/<w:style [\s\S]*?<\/w:style>/g) ?? []) {
    const id = st.match(/w:styleId="([^"]+)"/)?.[1]; const num = st.match(/<w:numId w:val="(\d+)"/)?.[1];
    if (id && num) parStyle.set(id, { numId: num, ilvl: Number(st.match(/<w:ilvl w:val="(\d+)"/)?.[1] ?? 0) });
  }
  const compteurs = new Map<string, number[]>();
  return (p) => {
    const pPr = p.match(/<w:pPr>[\s\S]*?<\/w:pPr>/)?.[0] ?? '';
    let numId = pPr.match(/<w:numId w:val="(\d+)"/)?.[1];
    let ilvl = Number(pPr.match(/<w:ilvl w:val="(\d+)"/)?.[1] ?? 0);
    if (!numId) { const st = parStyle.get(pPr.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? ''); if (st) { numId = st.numId; ilvl = st.ilvl; } }
    if (!numId || numId === '0') return '';
    const lv = niveaux.get(abstraits.get(numId) ?? '');
    const def = lv?.get(ilvl);
    if (!lv || !def || def.fmt === 'none') return '';
    if (def.fmt === 'bullet') return '- ';
    const c = compteurs.get(numId) ?? [];
    for (let k = 0; k < ilvl; k++) c[k] ??= lv.get(k)?.debut ?? 1;
    c[ilvl] = c[ilvl] === undefined ? def.debut : c[ilvl] + 1;
    c.length = ilvl + 1;
    compteurs.set(numId, c);
    const libelle = def.texte.replace(/%(\d)/g, (_, k: string) => libelleNiveau(lv.get(Number(k) - 1)?.fmt ?? 'decimal', c[Number(k) - 1] ?? 1));
    return libelle.trim() ? `${libelle.trim()} ` : '';
  };
}

/** Découpe en éléments de premier niveau en respectant l'imbrication (tableaux dans des tableaux). */
function enfants(xml: string, balise: 'w:tbl' | 'w:tr' | 'w:tc'): string[] {
  const res: string[] = [];
  const ouvre = new RegExp(`<${balise}[\\s>]`, 'g');
  let m: RegExpExecArray | null;
  let depuis = 0;
  while ((ouvre.lastIndex = depuis, m = ouvre.exec(xml))) {
    let profondeur = 0;
    const re = new RegExp(`<${balise}[\\s>]|</${balise}>`, 'g');
    re.lastIndex = m.index;
    let fin = -1;
    let t: RegExpExecArray | null;
    while ((t = re.exec(xml))) {
      profondeur += t[0].startsWith('</') ? -1 : 1;
      if (profondeur === 0) { fin = re.lastIndex; break; }
    }
    if (fin < 0) break;
    res.push(xml.slice(m.index, fin));
    depuis = fin;
  }
  return res;
}

/** Tableau Word → lignes de cellules ; une cellule fusionnée horizontalement (gridSpan) est répétée pour garder l'alignement. */
function tableau(xml: string, numeroter?: Numeroteur) {
  return {
    type: 'table' as const,
    rows: enfants(xml, 'w:tr').map((tr) => ({
      cells: enfants(tr, 'w:tc').flatMap((tc) => {
        const span = Number(tc.match(/<w:gridSpan w:val="(\d+)"/)?.[1] ?? 1);
        const contenu = paragraphes(tc.replace(/<w:tbl[\s>][\s\S]*<\/w:tbl>/g, ''), numeroter).join('\n');
        return Array.from({ length: Math.max(1, span) }, () => ({ content: contenu }));
      }),
    })),
  };
}

/** avecNumeros : les listes automatiques de Word gardent leur numérotation (« a) », « 1. ») ; utile aux modèles du DAO. */
export async function lireDocx(tampon: Buffer, avecNumeros = false): Promise<DocxLu> {
  const zip = await JSZip.loadAsync(tampon);
  const document = await zip.file('word/document.xml')?.async('string');
  if (!document) throw new Error('Document Word illisible (word/document.xml absent).');
  const num = avecNumeros ? numeroteur(await zip.file('word/numbering.xml')?.async('string'), await zip.file('word/styles.xml')?.async('string')) : undefined;
  const corps = document.match(/<w:body>([\s\S]*)<\/w:body>/)?.[1] ?? document;
  const lignes: string[] = [];
  const tableaux: DocxLu['tableaux'] = [];
  // Parcours dans l'ordre : paragraphes hors tableaux, et tableaux (leur texte est aussi ajouté, ligne par ligne)
  let reste = corps;
  for (const tbl of enfants(corps, 'w:tbl')) {
    const i = reste.indexOf(tbl);
    lignes.push(...paragraphes(reste.slice(0, i), num));
    const t = tableau(tbl, num);
    tableaux.push(t);
    for (const r of t.rows) {
      const uniques = r.cells.map((c) => c.content.replace(/\n/g, ' ')).filter((c, j, a) => c && a.indexOf(c) === j);
      if (uniques.length) lignes.push(uniques.join(' | '));
    }
    reste = reste.slice(i + tbl.length);
  }
  lignes.push(...paragraphes(reste, num));
  return { texte: lignes.join('\n'), tableaux };
}
