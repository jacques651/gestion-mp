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

/** Paragraphes d'un fragment (un par <w:p>), sans les lignes vides. */
function paragraphes(xml: string): string[] {
  return (xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? []).map((p) => texteXml(p).replace(/[ \t ]+/g, ' ').trim()).filter(Boolean);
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
function tableau(xml: string) {
  return {
    type: 'table' as const,
    rows: enfants(xml, 'w:tr').map((tr) => ({
      cells: enfants(tr, 'w:tc').flatMap((tc) => {
        const span = Number(tc.match(/<w:gridSpan w:val="(\d+)"/)?.[1] ?? 1);
        const contenu = paragraphes(tc.replace(/<w:tbl[\s>][\s\S]*<\/w:tbl>/g, '')).join('\n');
        return Array.from({ length: Math.max(1, span) }, () => ({ content: contenu }));
      }),
    })),
  };
}

export async function lireDocx(tampon: Buffer): Promise<DocxLu> {
  const zip = await JSZip.loadAsync(tampon);
  const document = await zip.file('word/document.xml')?.async('string');
  if (!document) throw new Error('Document Word illisible (word/document.xml absent).');
  const corps = document.match(/<w:body>([\s\S]*)<\/w:body>/)?.[1] ?? document;
  const lignes: string[] = [];
  const tableaux: DocxLu['tableaux'] = [];
  // Parcours dans l'ordre : paragraphes hors tableaux, et tableaux (leur texte est aussi ajouté, ligne par ligne)
  let reste = corps;
  for (const tbl of enfants(corps, 'w:tbl')) {
    const i = reste.indexOf(tbl);
    lignes.push(...paragraphes(reste.slice(0, i)));
    const t = tableau(tbl);
    tableaux.push(t);
    for (const r of t.rows) {
      const uniques = r.cells.map((c) => c.content.replace(/\n/g, ' ')).filter((c, j, a) => c && a.indexOf(c) === j);
      if (uniques.length) lignes.push(uniques.join(' | '));
    }
    reste = reste.slice(i + tbl.length);
  }
  lignes.push(...paragraphes(reste));
  return { texte: lignes.join('\n'), tableaux };
}
