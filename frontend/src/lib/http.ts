// Partie 25.1 — Lecture des réponses de l'API avec erreurs typées (statut HTTP + code métier)
export class ErreurApi extends Error {
  constructor(message: string, public statut: number, public code?: string) {
    super(message);
    this.name = 'ErreurApi';
  }
  /** Vrai si le serveur refuse l'accès faute de licence activée sur ce poste. */
  get estLicenceRequise(): boolean {
    return this.statut === 403 && this.code === 'LICENCE_REQUISE';
  }
}

/** Renvoie le corps JSON ou lance une ErreurApi (jamais de promesse qui reste en attente). */
export async function lireJson<T>(rep: Response): Promise<T> {
  if (rep.status === 204) return undefined as T;
  const corps = await rep.json().catch(() => null);
  if (!rep.ok) throw new ErreurApi(corps?.erreur ?? `Erreur serveur (${rep.status})`, rep.status, corps?.code);
  return corps as T;
}

export const estLicenceRequise = (e: unknown): boolean => e instanceof ErreurApi && e.estLicenceRequise;
