// Partie 5 du manuel — Client HTTP : fiche entreprise
import type { EntrepriseDetail } from '@domain/entities';
import { lireJson } from '@frontend/lib/http';

export const getEntreprise = () => fetch('/api/entreprise').then((r) => lireJson<EntrepriseDetail>(r));

export const majEntreprise = (d: Partial<EntrepriseDetail>) =>
  fetch('/api/entreprise', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
    .then((r) => lireJson<EntrepriseDetail>(r));

/** Champs utilisés par la lettre de soumission (Partie 5) encore vides. */
export function champsLettreManquants(e: EntrepriseDetail): string[] {
  const manquants: [keyof EntrepriseDetail, string][] = [
    // Inscription simplifiée : l'IFU peut manquer, il est requis pour la lettre
    ['ifu', 'IFU'], ['adresse', 'adresse'], ['telephone', 'téléphone'], ['email', 'email'],
    ['banqueCaution', 'banque / assurance de la caution'], ['qualiteSignataire', 'qualité du signataire'],
  ];
  return manquants.filter(([k]) => !String(e[k] ?? '').trim()).map(([, libelle]) => libelle);
}

// Partie 5 · Logo de l'entreprise (PNG ou JPG, 1 Mo maximum)
export const TAILLE_MAX_LOGO = 1024 * 1024;
export function envoyerLogo(fichier: File): Promise<EntrepriseDetail> {
  const donnees = new FormData();
  donnees.append('logo', fichier);
  return fetch('/api/entreprise/logo', { method: 'POST', body: donnees }).then((r) => lireJson<EntrepriseDetail>(r));
}
export const supprimerLogo = () => fetch('/api/entreprise/logo', { method: 'DELETE' }).then((r) => lireJson<void>(r));
/** Image du logo (route protégée : récupérée avec le jeton puis affichée via une URL locale). */
export async function urlLogo(): Promise<string | null> {
  const r = await fetch('/api/entreprise/logo');
  return r.ok ? URL.createObjectURL(await r.blob()) : null;
}
