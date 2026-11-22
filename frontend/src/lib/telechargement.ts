// Partie 10 · Téléchargement d'un fichier protégé : jeton ajouté par l'intercepteur, puis enregistrement local
import { lireJson } from '@frontend/lib/http';

export async function telechargerFichier(url: string, nomFichier: string): Promise<void> {
  const rep = await fetch(url);
  if (!rep.ok) await lireJson<never>(rep); // lance l'ErreurApi correspondante (licence, 400, 404…)
  const lienBlob = URL.createObjectURL(await rep.blob());
  const lien = Object.assign(document.createElement('a'), { href: lienBlob, download: nomFichier });
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(lienBlob), 1000);
}
