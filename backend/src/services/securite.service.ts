// Partie 22.1 — Hachage des mots de passe (bcrypt) et jetons JWT
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

/** Coût bcrypt (2^12 itérations, au-dessus du minimum de 10 exigé). */
export const BCRYPT_ROUNDS = 12;
export const DUREE_JETON = '7d';
const SECRET_DEV = 'gestion-mp-secret-dev-a-changer';

export type Role = 'ADMIN' | 'SOUMISSIONNAIRE';
export interface UtilisateurJeton {
  userId: number;
  entrepriseId: number | null;
  role: Role;
  /** Sécurité — mot de passe par défaut : seules les routes /api/auth/* sont accessibles. */
  mdpAChanger?: boolean;
}

export async function hasherMotDePasse(motDePasse: string): Promise<string> {
  return bcrypt.hash(motDePasse, BCRYPT_ROUNDS);
}

export async function verifierMotDePasse(motDePasse: string, hache: string): Promise<boolean> {
  return bcrypt.compare(motDePasse, hache);
}

/**
 * Clé de signature :
 * 1. variable d'environnement JWT_SECRET si définie ;
 * 2. en production, clé aléatoire générée au premier démarrage et conservée dans data/jwt-secret
 *    (jamais la clé de dev, sinon n'importe qui pourrait fabriquer un jeton) ;
 * 3. en développement, clé par défaut.
 */
let secretCache: string | null = null;
export function obtenirSecret(dossierData?: string): string {
  if (secretCache) return secretCache;
  if (process.env.JWT_SECRET) return (secretCache = process.env.JWT_SECRET);
  if (process.env.NODE_ENV === 'production' && dossierData) {
    const fichier = path.join(dossierData, 'jwt-secret');
    if (!fs.existsSync(fichier)) fs.writeFileSync(fichier, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
    return (secretCache = fs.readFileSync(fichier, 'utf8').trim());
  }
  return (secretCache = SECRET_DEV);
}

export function signerJeton(u: UtilisateurJeton, secret = obtenirSecret()): string {
  return jwt.sign(u, secret, { expiresIn: DUREE_JETON, algorithm: 'HS256' });
}

/** Décode et vérifie le jeton ; renvoie null s'il est invalide ou expiré. */
export function verifierJeton(jeton: string, secret = obtenirSecret()): UtilisateurJeton | null {
  try {
    const p = jwt.verify(jeton, secret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    if (typeof p.userId !== 'number' || (p.role !== 'ADMIN' && p.role !== 'SOUMISSIONNAIRE')) return null;
    return {
      userId: p.userId, entrepriseId: typeof p.entrepriseId === 'number' ? p.entrepriseId : null, role: p.role,
      ...(p.mdpAChanger === true ? { mdpAChanger: true } : {}),
    };
  } catch {
    return null;
  }
}
