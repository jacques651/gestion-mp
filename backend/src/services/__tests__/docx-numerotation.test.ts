// Modèles du DAO : la numérotation automatique de Word (« a) », « b) »…) et les retraits sont repris à la lecture
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { lireDocx } from '@backend/services/docx-reader';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const p = (t: string, pPr = '') => `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;
const num = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="10"/></w:numPr>';

async function docx(): Promise<Buffer> {
  const z = new JSZip();
  z.file('word/document.xml', `<w:document ${W}><w:body>${p('Nous, les soussignés attestons que :')}${p('Premier', num)}${p('Deuxième', num)}${p('Rabais : [Détailler]', '<w:ind w:left="450"/>')}${p('Troisième', num)}</w:body></w:document>`);
  z.file('word/numbering.xml', `<w:numbering ${W}><w:abstractNum w:abstractNumId="3"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%1)"/></w:lvl></w:abstractNum><w:num w:numId="10"><w:abstractNumId w:val="3"/></w:num></w:numbering>`);
  return z.generateAsync({ type: 'nodebuffer' });
}

describe('Lecture Word avec numérotation', () => {
  it('alinéas a), b), c) et retrait conservés ; lecture simple inchangée', async () => {
    const b = await docx();
    expect((await lireDocx(b, true)).texte.split('\n')).toEqual(['Nous, les soussignés attestons que :', 'a) Premier', 'b) Deuxième', ' Rabais : [Détailler]', 'c) Troisième']);
    expect((await lireDocx(b)).texte.split('\n')).toEqual(['Nous, les soussignés attestons que :', 'Premier', 'Deuxième', 'Rabais : [Détailler]', 'Troisième']);
  });
});
