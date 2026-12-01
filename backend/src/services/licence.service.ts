// Partie 23.2 — Licence du poste : empreinte, activation, état
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { dossierData } from '@backend/db/index';
import { CLE_PUBLIQUE_FOURNISSEUR } from '@backend/licence/cle-publique';
import { formaterEmpreinte, verifierLicence, type ContenuLicence, type ResultatLicence } from '@backend/licence/format';
import { aujourdhuiISO } from '@domain/rules/secop.rules';

const fichierInstallation = path.join(dossierData, 'installation-id');
const fichierLicence = path.join(dossierData, 'licence.key');

/**
 * Empreinte du poste : identifiant aléatoire créé à la première exécution et conservé dans data/.
 * (Dans Docker, le matériel n'est pas lisible de façon fiable : l'identité suit le dossier data/.)
 */
export function obtenirEmpreinte(): string {
  if (!fs.existsSync(fichierInstallation)) {
    fs.writeFileSync(fichierInstallation, crypto.randomBytes(10).toString('hex'), { mode: 0o600 });
  }
  return formaterEmpreinte(Buffer.from(fs.readFileSync(fichierInstallation, 'utf8').trim(), 'hex'));
}

function verifier(cle: string): ResultatLicence {
  if (!CLE_PUBLIQUE_FOURNISSEUR) return { valide: false, raison: 'Clé publique du fournisseur absente : exécutez « npm run licence:init ».' };
  return verifierLicence(cle, obtenirEmpreinte(), CLE_PUBLIQUE_FOURNISSEUR, aujourdhuiISO());
}

export interface EtatLicence {
  active: boolean;
  empreinte: string;
  client: string | null;
  expireLe: string | null;
  message: string;
}

/** État recalculé (l'expiration est revérifiée chaque jour). */
let cache: { jour: string; etat: EtatLicence } | null = null;
/**
 * Mode développement : licence désactivée avec « npm run dev » (option --sans-licence du script backend).
 * Jamais dans l'exécutable livré (process.pkg) ni avec « npm start ».
 */
export const LICENCE_DESACTIVEE = !(process as { pkg?: unknown }).pkg && process.argv.includes('--sans-licence');

export function etatLicence(): EtatLicence {
  if (LICENCE_DESACTIVEE) return { active: true, empreinte: obtenirEmpreinte(), client: 'Mode développement', expireLe: null, message: 'Mode développement : licence désactivée' };
  const jour = aujourdhuiISO();
  if (cache?.jour === jour) return cache.etat;
  const empreinte = obtenirEmpreinte();
  let etat: EtatLicence = { active: false, empreinte, client: null, expireLe: null, message: 'Aucune licence activée sur ce poste' };
  if (fs.existsSync(fichierLicence)) {
    const r = verifier(fs.readFileSync(fichierLicence, 'utf8'));
    etat = r.valide
      ? { active: true, empreinte, client: r.licence.client, expireLe: r.licence.expireLe, message: `Licence accordée à ${r.licence.client}` }
      : { ...etat, message: r.raison };
  }
  cache = { jour, etat };
  return etat;
}

export function activerLicence(cle: string): { ok: true; licence: ContenuLicence } | { ok: false; raison: string } {
  const r = verifier(cle);
  if (!r.valide) return { ok: false, raison: r.raison };
  fs.writeFileSync(fichierLicence, cle.replace(/\s+/g, ''), { mode: 0o600 });
  cache = null;
  return { ok: true, licence: r.licence };
}
