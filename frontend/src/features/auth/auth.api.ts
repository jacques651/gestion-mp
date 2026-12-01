// Partie 22.4 — Client d'authentification + intercepteur (jeton ajouté à chaque appel /api)
export const CLE_JETON = 'tk-token';

export interface UtilisateurConnecte {
  id: number;
  email: string;
  nom: string | null;
  role: 'ADMIN' | 'SOUMISSIONNAIRE';
  entrepriseId: number | null;
  entrepriseNom: string | null;
  /** Partie 26 — Compte créé avec un mot de passe par défaut. */
  doitChangerMotDePasse: boolean;
}

export interface InscriptionData {
  nom: string;
  email: string;
  motDePasse: string;
  entrepriseNom: string;
  /** Facultatif : saisi plus tard dans « Fiche de l’entreprise ». */
  entrepriseIfu?: string;
}

export function lireJeton(): string | null {
  try { return localStorage.getItem(CLE_JETON); } catch { return null; }
}
export function enregistrerJeton(jeton: string | null): void {
  try {
    if (jeton) localStorage.setItem(CLE_JETON, jeton);
    else localStorage.removeItem(CLE_JETON);
  } catch { /* stockage indisponible */ }
}

/** Fonction appelée quand le serveur répond 401 (session expirée) : branchée par AuthContext. */
let surSessionExpiree: () => void = () => {};
export function definirSurSessionExpiree(f: () => void): void { surSessionExpiree = f; }

/**
 * Intercepteur global : ajoute « Authorization: Bearer <jeton> » à toutes les requêtes /api
 * (les modules existants utilisent fetch directement, sans modification).
 */
let installe = false;
export function installerIntercepteur(): void {
  if (installe) return;
  installe = true;
  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async (entree: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entree === 'string' ? entree : entree instanceof URL ? entree.pathname : entree.url;
    const estApi = url.startsWith('/api') || url.startsWith(`${window.location.origin}/api`);
    const jeton = lireJeton();
    if (!estApi || !jeton) return fetchOriginal(entree, init);

    const entetes = new Headers(init?.headers ?? (entree instanceof Request ? entree.headers : undefined));
    if (!entetes.has('Authorization')) entetes.set('Authorization', `Bearer ${jeton}`);
    const rep = await fetchOriginal(entree, { ...init, headers: entetes });
    if (rep.status === 401 && !url.includes('/api/auth/login')) surSessionExpiree();
    return rep;
  };
}

async function lire<T>(rep: Response): Promise<T> {
  const corps = await rep.json().catch(() => null);
  if (!rep.ok) throw new Error(corps?.erreur ?? `Erreur serveur (${rep.status})`);
  return corps as T;
}

export const login = (email: string, motDePasse: string) =>
  fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, motDePasse }) })
    .then((r) => lire<{ token: string; utilisateur: UtilisateurConnecte; mustChangePassword: boolean }>(r));

export const register = (data: InscriptionData) =>
  fetch('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    .then((r) => lire<UtilisateurConnecte>(r));

export const getMe = () => fetch('/api/auth/me').then((r) => lire<UtilisateurConnecte>(r));

/** Partie 26 — Changement du mot de passe de l'utilisateur connecté. */
export const changerMotDePasse = (actuel: string, nouveau: string) =>
  fetch('/api/auth/mot-de-passe', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actuel, nouveau }) })
    .then((r) => lire<{ ok: true; token: string }>(r));
