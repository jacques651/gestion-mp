// Partie 8 — Client HTTP : groupement d'entreprises
import type { GroupementVue, NouveauGroupementData } from '@domain/entities';
import { ErreurApi, lireJson } from '@frontend/lib/http';

/** Groupement du marché, ou null s'il n'y en a pas (404). */
export async function getGroupement(marcheId: number): Promise<GroupementVue | null> {
  try {
    return await fetch(`/api/marches/${marcheId}/groupement`).then((r) => lireJson<GroupementVue>(r));
  } catch (e) {
    if (e instanceof ErreurApi && e.statut === 404 && !e.code) return null;
    throw e;
  }
}

export const creerGroupement = (marcheId: number, d: NouveauGroupementData) =>
  fetch(`/api/marches/${marcheId}/groupement`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
    .then((r) => lireJson<GroupementVue>(r));

export const supprimerGroupement = (marcheId: number) =>
  fetch(`/api/marches/${marcheId}/groupement`, { method: 'DELETE' }).then((r) => lireJson<void>(r));

export const chercherPartenaire = (ifu: string) =>
  fetch(`/api/groupements/partenaire?ifu=${encodeURIComponent(ifu)}`).then((r) => lireJson<{ trouve: boolean; ifu: string; raisonSociale?: string }>(r));

/** Partie 8.2 — Téléchargement de l'accord de groupement (PDF). */
export async function telechargerAccord(groupementId: number, numeroDao: string): Promise<void> {
  const rep = await fetch(`/api/groupements/${groupementId}/accord-pdf`);
  if (!rep.ok) await lireJson<never>(rep);
  const url = URL.createObjectURL(await rep.blob());
  const nom = `accord-groupement-${numeroDao.normalize('NFD').replace(/[̀-ͯ°]/g, '').replace(/[^A-Za-z0-9-]+/g, '_')}.pdf`;
  const lien = Object.assign(document.createElement('a'), { href: url, download: nom });
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
