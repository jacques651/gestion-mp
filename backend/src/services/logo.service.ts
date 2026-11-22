// Partie 5 du manuel · Logo de l'entreprise (papier en-tête de la lettre, page de garde)
// Un fichier par entreprise : data/logos/entreprise-<id>.png ou .jpg (isolation entre entreprises).
import fs from 'node:fs';
import path from 'node:path';
import { dossierData } from '@backend/db/index';

export const TAILLE_MAX_LOGO = 1024 * 1024; // 1 Mo
export const dossierLogos = path.resolve(dossierData, 'logos');

/** Type d'image d'après sa signature (et non d'après son nom) : PNG ou JPEG uniquement. */
export function typeImage(t: Buffer): 'png' | 'jpg' | null {
  if (t.length > 8 && t.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (t.length > 3 && t[0] === 0xff && t[1] === 0xd8 && t[2] === 0xff) return 'jpg';
  return null;
}

/** Chemin du logo de l'entreprise, ou null si aucun logo. */
export function cheminLogo(entrepriseId: number): string | null {
  for (const ext of ['png', 'jpg']) {
    const f = path.join(dossierLogos, `entreprise-${entrepriseId}.${ext}`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

export function supprimerLogo(entrepriseId: number): void {
  for (const ext of ['png', 'jpg']) fs.rmSync(path.join(dossierLogos, `entreprise-${entrepriseId}.${ext}`), { force: true });
}

/** Enregistre le logo (remplace le précédent). Retourne un message d'erreur, ou null si tout va bien. */
export function enregistrerLogo(entrepriseId: number, tampon: Buffer): string | null {
  if (tampon.length > TAILLE_MAX_LOGO) return 'Logo trop volumineux (1 Mo maximum).';
  const type = typeImage(tampon);
  if (!type) return 'Le logo doit être une image PNG ou JPG.';
  fs.mkdirSync(dossierLogos, { recursive: true });
  supprimerLogo(entrepriseId);
  fs.writeFileSync(path.join(dossierLogos, `entreprise-${entrepriseId}.${type}`), tampon, { mode: 0o600 });
  return null;
}
