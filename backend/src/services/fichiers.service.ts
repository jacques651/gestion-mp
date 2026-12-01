// Partie 9 et 10 · Pièces jointes (CV, diplômes, factures, cartes grises, mises à disposition)
// Rangement : data/fichiers/entreprise-<id>/<nom généré> : isolation stricte entre entreprises.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { dossierData } from '@backend/db/index';

export const TAILLE_MAX_FICHIER = 5 * 1024 * 1024; // 5 Mo
export type TypeFichier = 'pdf' | 'png' | 'jpg' | 'docx';
export const TYPES_MIME: Record<TypeFichier, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };

/** Type d'après la signature du contenu (jamais d'après le nom) : PDF, PNG ou JPEG. */
export function typeFichier(t: Buffer): TypeFichier | null {
  if (t.subarray(0, 5).toString() === '%PDF-') return 'pdf';
  if (t.length > 8 && t.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (t.length > 3 && t[0] === 0xff && t[1] === 0xd8 && t[2] === 0xff) return 'jpg';
  // Archives · DAO au format Word (archive ZIP « PK »), accepté seulement là où il est demandé
  if (t.length > 4 && t[0] === 0x50 && t[1] === 0x4b && t[2] === 0x03 && t[3] === 0x04) return 'docx';
  return null;
}

export const dossierEntreprise = (entrepriseId: number) => path.resolve(dossierData, 'fichiers', `entreprise-${entrepriseId}`);

/** Enregistre la pièce et renvoie son nom généré ; erreur lisible si type ou taille refusés. */
export function enregistrerFichier(entrepriseId: number, prefixe: string, tampon: Buffer, o: { tailleMax?: number; docx?: boolean } = {}): { nom: string } | { erreur: string } {
  if (!tampon.length) return { erreur: 'Fichier vide.' };
  if (tampon.length > (o.tailleMax ?? TAILLE_MAX_FICHIER)) return { erreur: `Fichier trop volumineux (${Math.round((o.tailleMax ?? TAILLE_MAX_FICHIER) / 1048576)} Mo maximum).` };
  const type = typeFichier(tampon);
  if (!type || (type === 'docx' && !o.docx)) return { erreur: o.docx ? 'Format refusé : PDF ou Word (.docx) uniquement.' : 'Format refusé : PDF, PNG ou JPG uniquement.' };
  const dossier = dossierEntreprise(entrepriseId);
  fs.mkdirSync(dossier, { recursive: true });
  const nom = `${prefixe.replace(/[^a-z0-9-]/gi, '')}-${crypto.randomUUID()}.${type}`;
  fs.writeFileSync(path.join(dossier, nom), tampon, { mode: 0o600 });
  return { nom };
}

/** Chemin d'une pièce de l'entreprise, ou null (nom invalide ou fichier absent). */
export function cheminFichier(entrepriseId: number, nom: string | null | undefined): string | null {
  if (!nom || !/^[a-z0-9-]+\.(pdf|png|jpg|docx)$/i.test(nom)) return null;
  const f = path.join(dossierEntreprise(entrepriseId), nom);
  return fs.existsSync(f) ? f : null;
}

export function supprimerFichier(entrepriseId: number, nom: string | null | undefined): void {
  const f = cheminFichier(entrepriseId, nom);
  if (f) fs.rmSync(f, { force: true });
}

/** Lecture d'un envoi multipart (un fichier, champs texte facultatifs). */
export async function lireEnvoi(req: FastifyRequest): Promise<{ tampon: Buffer | null; nomOrigine: string; champs: Record<string, string> } | { erreur: string; statut: number }> {
  if (!req.isMultipart()) return { erreur: 'Envoyez le fichier en multipart/form-data.', statut: 400 };
  let tampon: Buffer | null = null;
  let nomOrigine = '';
  const champs: Record<string, string> = {};
  try {
    for await (const p of req.parts()) {
      if (p.type === 'file') { nomOrigine = p.filename; tampon = await p.toBuffer(); }
      else champs[p.fieldname] = String(p.value ?? '').trim();
    }
  } catch (e) {
    if ((e as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') return { erreur: 'Fichier trop volumineux (5 Mo maximum).', statut: 413 };
    return { erreur: 'Envoi du fichier interrompu ou invalide.', statut: 400 };
  }
  return { tampon, nomOrigine, champs };
}
