// Partie 26 — Préparation des tests E2E : serveur joignable, compte de démonstration, licence active.
// Si la licence n'est pas activée et que la clé privée du fournisseur est présente sur ce poste
// (licence-fournisseur/cle-privee.pem), une licence de test est émise et activée automatiquement.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FullConfig } from '@playwright/test';

/** Compte de démonstration créé par seed:demo (mot de passe par défaut à changer à la 1re connexion). */
export const MDP_PAR_DEFAUT = 'Admin123!';
/** Mot de passe fixé par les tests E2E (modifiable par la variable E2E_MOT_DE_PASSE). */
export const COMPTE_E2E = { email: 'admin@admin.bf', motDePasse: process.env.E2E_MOT_DE_PASSE ?? 'GestionMP-E2E-2026' };

const json = (corps: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });

export default async function preparation(config: FullConfig): Promise<void> {
  const base = config.projects[0].use.baseURL ?? 'http://localhost:8080';

  // 1. Serveur joignable
  const sante = await fetch(`${base}/api/health`).catch(() => null);
  if (!sante?.ok) throw new Error(`Serveur injoignable sur ${base}. Lancez d'abord : docker compose up -d --build`);

  // 2. Compte de démonstration : mot de passe des tests, ou mot de passe par défaut à remplacer (Sécurité)
  let rep = await fetch(`${base}/api/auth/login`, json({ email: COMPTE_E2E.email, motDePasse: COMPTE_E2E.motDePasse }));
  if (rep.status === 401) rep = await fetch(`${base}/api/auth/login`, json({ email: COMPTE_E2E.email, motDePasse: MDP_PAR_DEFAUT }));
  if (rep.status === 429) throw new Error(`Compte ${COMPTE_E2E.email} temporairement bloqué (trop de tentatives). Réessayez dans 15 minutes.`);
  if (!rep.ok) throw new Error(`Connexion ${COMPTE_E2E.email} impossible. Créez les données de démonstration : npm run seed:demo:docker`);
  let { token, mustChangePassword } = (await rep.json()) as { token: string; mustChangePassword: boolean };
  if (mustChangePassword) {
    const chg = await fetch(`${base}/api/auth/mot-de-passe`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ actuel: MDP_PAR_DEFAUT, nouveau: COMPTE_E2E.motDePasse }),
    });
    if (!chg.ok) throw new Error(`Changement du mot de passe par défaut impossible : ${await chg.text()}`);
    ({ token } = (await chg.json()) as { token: string });
    console.log(`Mot de passe de ${COMPTE_E2E.email} remplacé par celui des tests E2E.`);
  }

  // 3. Licence
  const statut = (await (await fetch(`${base}/api/licence/statut`)).json()) as { active: boolean; empreinte: string };
  if (statut.active) return;
  const clePrivee = path.resolve('licence-fournisseur/cle-privee.pem');
  if (!fs.existsSync(clePrivee)) {
    throw new Error(`Licence non activée (poste ${statut.empreinte}). Activez-la dans l'application ou lancez les tests depuis le poste du fournisseur.`);
  }
  const contenu = { v: 1, empreinte: statut.empreinte, client: 'Tests E2E', emisLe: new Date().toISOString().slice(0, 10), expireLe: null };
  const donnees = Buffer.from(JSON.stringify(contenu), 'utf8');
  const cle = `GMP1-${donnees.toString('base64url')}.${crypto.sign(null, donnees, fs.readFileSync(clePrivee, 'utf8')).toString('base64url')}`;
  const activation = await fetch(`${base}/api/licence/activer`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ cle }),
  });
  if (!activation.ok) throw new Error(`Activation de la licence de test refusée : ${await activation.text()}`);
}
