// Partie 10 du manuel (Checklist) — Fonctions pures du dossier de soumission (noms, CSV)

/** « AOO N°2026-042 » → « AOO_N2026-042 » : lettres, chiffres, tirets ; accents et symboles retirés. */
export function nettoyerNomFichier(texte: string): string {
  const propre = texte
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/°/g, '')
    .replace(/[^A-Za-z0-9-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');
  return propre || 'sans_numero';
}

/** Cellule CSV (séparateur « ; » attendu par Excel en français) : guillemets si nécessaire. */
function cellule(v: string | number): string {
  const s = typeof v === 'number' ? nombreCsv(v) : v;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Nombre au format Excel français : virgule décimale, sans séparateur de milliers. */
export function nombreCsv(n: number): string {
  return (Math.round(n * 100) / 100).toString().replace('.', ',');
}

/** CSV UTF-8 avec BOM (ouverture correcte des accents dans Excel). */
export function versCsv(entetes: string[], lignes: (string | number)[][]): string {
  return '﻿' + [entetes, ...lignes].map((l) => l.map(cellule).join(';')).join('\r\n') + '\r\n';
}
