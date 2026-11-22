// Partie 5 — Client HTTP : génération et téléchargement de la lettre de soumission
import type { LettreData } from '@domain/entities';

export async function genererLettre(data: LettreData): Promise<void> {
  const rep = await fetch('/api/lettres/generer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!rep.ok) {
    const corps = await rep.json().catch(() => null);
    throw new Error(corps?.erreur ?? `Erreur serveur (${rep.status})`);
  }
  // Téléchargement du PDF reçu
  const blob = await rep.blob();
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = `lettre-soumission-${data.numeroDao.replace(/[^\w-]+/g, '_')}.pdf`;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
