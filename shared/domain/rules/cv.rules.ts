// Partie 9 · Contrôle de cohérence des années de diplôme d'un expert
import type { DiplomeExpert } from '@domain/entities/Expert';

/** Âge minimal plausible à l'obtention d'un diplôme (CAP, BEPC…). */
export const AGE_MIN_DIPLOME = 14;

/**
 * Avertissements (jamais bloquants) : année illisible, dans le futur, avant la naissance + 14 ans,
 * ou postérieure de plus de 60 ans à la naissance. L'utilisateur peut les ignorer.
 */
export function alertesDiplomes(dateNaissance: string | null | undefined, diplomes: DiplomeExpert[], anneeCourante = new Date().getFullYear()): string[] {
  const naissance = dateNaissance && /^\d{4}/.test(dateNaissance) ? Number(dateNaissance.slice(0, 4)) : null;
  const alertes: string[] = [];
  for (const d of diplomes) {
    const nom = d.diplome?.trim() || 'Diplôme';
    const annee = Number(String(d.annee ?? '').trim().match(/\d{4}/)?.[0] ?? NaN);
    if (!Number.isFinite(annee)) { alertes.push(`${nom} : année « ${d.annee || 'vide'} » illisible (format AAAA attendu).`); continue; }
    if (annee > anneeCourante) alertes.push(`${nom} : l'année ${annee} est dans le futur.`);
    if (naissance !== null && annee < naissance + AGE_MIN_DIPLOME) alertes.push(`${nom} : obtenu en ${annee}, soit à ${annee - naissance} ans (naissance en ${naissance}). Vérifiez l'année.`);
    if (naissance !== null && annee > naissance + 60) alertes.push(`${nom} : obtenu en ${annee}, soit à plus de 60 ans. Vérifiez l'année.`);
  }
  return alertes;
}

/** « 2015-2019 », « 2015 à 2019 », « Depuis 2020 » → { de, a } pour le tableau d'expérience du modèle DAO. */
export function decouperPeriode(periode: string): { de: string; a: string } {
  const p = periode.replace(/\s+/g, ' ').trim();
  const m = p.match(/^(?:de(?:puis)?\s+)?(.+?)\s*(?:-|à|au|\/)\s*(.+)$/i);
  if (m) return { de: m[1].trim(), a: m[2].trim() };
  if (/^depuis\s+/i.test(p)) return { de: p.replace(/^depuis\s+/i, ''), a: "À ce jour" };
  return { de: p, a: '' };
}
