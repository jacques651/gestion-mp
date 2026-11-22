// Partie 19.2 — Client HTTP : vérification d'une ligne d'offre (proxy Vite /api → backend)
import type { StatutAlerte } from '@domain/rules';
import type { ArticleMercuriale } from '@domain/entities';

export interface ResultatVerificationLigne {
  statut: StatutAlerte;
  message?: string;
  article: ArticleMercuriale | null;
}

export async function verifierLigne(
  prixSaisi: number,
  codeArticle: string,
  epicentre: string,
  signal?: AbortSignal
): Promise<ResultatVerificationLigne> {
  const rep = await fetch('/api/offres/verifier-ligne', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prixSaisi, codeArticle, epicentre }),
    signal,
  });
  const corps = await rep.json();
  if (!rep.ok) throw new Error(corps?.erreur ?? `Erreur serveur (${rep.status})`);
  return corps as ResultatVerificationLigne;
}
