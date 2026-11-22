// Partie 23.5 — Client HTTP : licence du poste
export interface EtatLicence {
  active: boolean;
  empreinte: string;
  client: string | null;
  expireLe: string | null;
  message: string;
}

async function lire<T>(rep: Response): Promise<T> {
  const corps = await rep.json().catch(() => null);
  if (!rep.ok) throw new Error(corps?.erreur ?? `Erreur serveur (${rep.status})`);
  return corps as T;
}

export const getStatutLicence = () => fetch('/api/licence/statut').then((r) => lire<EtatLicence>(r));

export const activerLicence = (cle: string) =>
  fetch('/api/licence/activer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cle }) })
    .then((r) => lire<EtatLicence>(r));
