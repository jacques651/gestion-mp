// Partie 3.1 du manuel · Estimation de la durée de l'OCR d'un DAO scanné (10 à 30 secondes par page)
// Fonctions pures, sans dépendance au navigateur.

export const SECONDES_PAR_PAGE = { min: 10, max: 30 } as const;

/**
 * Nombre de pages d'un PDF, lu dans ses octets : valeur « /Count » de l'arbre des pages, sinon objets « /Type /Page ».
 * Retourne null si le PDF compresse sa structure (le nombre de pages ne peut alors pas être lu simplement).
 */
export function compterPagesPdf(octets: Uint8Array): number | null {
  // latin1 : un caractère par octet, suffisant pour lire les mots-clés de la structure PDF
  let texte = '';
  const PAS = 0x8000;
  for (let i = 0; i < octets.length; i += PAS) texte += String.fromCharCode(...octets.subarray(i, i + PAS));
  const comptes = [...texte.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)]
    .map((m) => Number(m[1] ?? m[2])).filter((n) => n > 0);
  if (comptes.length) return Math.max(...comptes);
  const pages = (texte.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  return pages > 0 ? pages : null;
}

const duree = (s: number) => {
  if (s < 60) return `${Math.max(1, Math.round(s))} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

/** Temps restant estimé, d'après le nombre de pages et le temps déjà écoulé. */
export function estimationOcr(pages: number | null, ecouleSecondes: number): { minSec: number; maxSec: number; texte: string } {
  if (!pages) return { minSec: 0, maxSec: 0, texte: `Compter ${SECONDES_PAR_PAGE.min} à ${SECONDES_PAR_PAGE.max} secondes par page.` };
  const minSec = Math.max(0, pages * SECONDES_PAR_PAGE.min - ecouleSecondes);
  const maxSec = Math.max(0, pages * SECONDES_PAR_PAGE.max - ecouleSecondes);
  if (maxSec === 0) return { minSec, maxSec, texte: 'Encore quelques instants…' };
  return {
    minSec, maxSec,
    texte: `${pages} page${pages > 1 ? 's' : ''} · temps restant estimé : ${minSec === 0 ? 'moins de ' : `${duree(minSec)} à `}${duree(maxSec)}`,
  };
}
