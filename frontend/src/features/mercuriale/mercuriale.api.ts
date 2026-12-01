// Partie 13.4 · Client HTTP : import et consultation de la mercuriale
import type { ArticleMercuriale } from '@domain/entities';
import { lireJson } from '@frontend/lib/http';

export interface ResumeImport {
  total: number;
  inseres: number;
  misAJour: number;
  erreurs: string[];
}

export async function importerMercuriale(fichier: File, epicentre: string, annee: number): Promise<ResumeImport> {
  const donnees = new FormData();
  // Champs texte avant le fichier (lecture en flux côté serveur)
  donnees.append('epicentre', epicentre);
  donnees.append('anneeVersion', String(annee));
  donnees.append('fichier', fichier);

  const rep = await fetch('/api/mercuriale/import', { method: 'POST', body: donnees });
  const corps = await rep.json().catch(() => null);
  if (!rep.ok) throw new Error(corps?.erreur ?? `Erreur serveur (${rep.status})`);
  return corps as ResumeImport;
}

// Partie 13.4 · Aperçu avant import : colonnes reconnues (intitulés d'origine) et premières lignes
export interface ApercuMercuriale {
  correspondance: Partial<Record<'codeArticle' | 'designation' | 'unite' | 'prixMinimum' | 'prixMoyen' | 'prixMaximum' | 'prixUnique', string>>;
  titre: string;
  total: number;
  valides: number;
  apercu: { codeArticle: string; designation: string; unite: string; prixMinimum: number; prixMoyen: number; prixMaximum: number }[];
  erreurs: string[];
}

export async function apercuMercuriale(fichier: File): Promise<ApercuMercuriale> {
  const donnees = new FormData();
  donnees.append('fichier', fichier);
  const rep = await fetch('/api/mercuriale/apercu', { method: 'POST', body: donnees });
  const corps = await rep.json().catch(() => null);
  if (!rep.ok) throw new Error(corps?.erreur ?? `Erreur serveur (${rep.status})`);
  return corps as ApercuMercuriale;
}

// Partie 13.4 · Consultation d'une mercuriale (épicentre + année)

/** Historique · une version par import ; enVigueur : la plus récente de l'épicentre (celle qui contrôle les prix). */
export interface VersionMercuriale { id: number; epicentre: string; anneeVersion: number; nombreArticles: number; nomFichier: string; importeLe: string; enVigueur: boolean; aUnFichier?: boolean }
export interface ConsultationMercuriale { articles: (ArticleMercuriale & { categorie: string })[]; categories: string[]; total: number }

export const listerVersions = () => fetch('/api/mercuriale/versions').then((r) => lireJson<VersionMercuriale[]>(r));

export function consulterMercuriale(epicentre: string, annee: number, q: string, categorie: string, signal?: AbortSignal, versionId?: number): Promise<ConsultationMercuriale> {
  const p = new URLSearchParams({ epicentre, annee: String(annee), q, categorie, ...(versionId ? { version: String(versionId) } : {}) });
  return fetch(`/api/mercuriale/consulter?${p}`, { signal }).then((r) => lireJson<ConsultationMercuriale>(r));
}
