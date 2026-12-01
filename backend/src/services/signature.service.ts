// Lot 3 · Signature électronique simple : image de la signature et du cachet de l'entreprise (PNG ou JPG),
// apposées automatiquement sur les documents générés du dossier final (produit seulement après validation).
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument as PdfLib, StandardFonts, rgb } from 'pdf-lib';
import { dossierData } from '@backend/db/index';
import { typeImage } from '@backend/services/logo.service';

export type TypeSignature = 'signature' | 'cachet';
export const TYPES_SIGNATURE: TypeSignature[] = ['signature', 'cachet'];
const dossier = () => path.resolve(dossierData, 'signatures');
export const TAILLE_MAX_SIGNATURE = 1024 * 1024;

export function cheminSignature(entrepriseId: number, type: TypeSignature): string | null {
  for (const ext of ['png', 'jpg']) {
    const f = path.join(dossier(), `entreprise-${entrepriseId}-${type}.${ext}`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}
export function supprimerSignature(entrepriseId: number, type: TypeSignature): void {
  for (const ext of ['png', 'jpg']) fs.rmSync(path.join(dossier(), `entreprise-${entrepriseId}-${type}.${ext}`), { force: true });
}
export function enregistrerSignature(entrepriseId: number, type: TypeSignature, tampon: Buffer): string | null {
  if (tampon.length > TAILLE_MAX_SIGNATURE) return 'Image trop volumineuse (1 Mo maximum).';
  const t = typeImage(tampon);
  if (!t) return 'L’image doit être au format PNG (fond transparent conseillé) ou JPG.';
  fs.mkdirSync(dossier(), { recursive: true });
  supprimerSignature(entrepriseId, type);
  fs.writeFileSync(path.join(dossier(), `entreprise-${entrepriseId}-${type}.${t}`), tampon, { mode: 0o600 });
  return null;
}

export interface ImagesSignature { signature: Buffer | null; cachet: Buffer | null; mention: string }

/** Images de l'entreprise (null si aucune n'est déposée). */
export function imagesSignature(entrepriseId: number, signataire: string | null, date: Date): ImagesSignature | null {
  const lire = (t: TypeSignature) => { const c = cheminSignature(entrepriseId, t); return c ? fs.readFileSync(c) : null; };
  const signature = lire('signature');
  const cachet = lire('cachet');
  if (!signature && !cachet) return null;
  return { signature, cachet, mention: `Signé électroniquement${signataire ? ` par ${signataire}` : ''} le ${String(date.getUTCDate()).padStart(2, '0')}/${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}` };
}

/**
 * Appose le cachet et la signature en bas à droite de la dernière page (zone de signature, au-dessus du pied de page),
 * avec la mention « Signé électroniquement par … le … ».
 */
export async function apposerSignature(pdf: Buffer, s: ImagesSignature): Promise<Buffer> {
  const doc = await PdfLib.load(pdf, { ignoreEncryption: true });
  const page = doc.getPage(doc.getPageCount() - 1);
  const { width } = page.getSize();
  const integrer = async (b: Buffer) => (typeImage(b) === 'png' ? doc.embedPng(b) : doc.embedJpg(b));
  const droite = width - 60;
  if (s.cachet) {
    const img = await integrer(s.cachet);
    const k = Math.min(95 / img.width, 95 / img.height);
    page.drawImage(img, { x: droite - 200, y: 92, width: img.width * k, height: img.height * k, opacity: 0.9 });
  }
  if (s.signature) {
    const img = await integrer(s.signature);
    const k = Math.min(150 / img.width, 60 / img.height);
    page.drawImage(img, { x: droite - img.width * k, y: 108, width: img.width * k, height: img.height * k });
  }
  const police = await doc.embedFont(StandardFonts.HelveticaOblique);
  const taille = 6.5;
  page.drawText(s.mention, { x: droite - police.widthOfTextAtSize(s.mention, taille), y: 84, size: taille, font: police, color: rgb(0.28, 0.33, 0.41) });
  return Buffer.from(await doc.save());
}
