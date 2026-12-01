// Partie 23.4 · Clé privée chiffrée par phrase secrète : chiffrement, mauvaise phrase, contrôle de correspondance
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
// @ts-expect-error module JavaScript des outils fournisseur (sans déclaration de types)
import { chiffrerCle, clePubliqueEmbarquee, correspond, dechiffrerCle } from '../scripts/licence/cle-chiffree.mjs';
import { CLE_PUBLIQUE_FOURNISSEUR } from '@backend/licence/cle-publique';
import { signerLicence, verifierLicence } from '@backend/licence/format';

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
const pemPrive = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const pemPublic = publicKey.export({ type: 'spki', format: 'pem' }).toString();

describe('Clé de licence chiffrée', () => {
  it('se déchiffre avec la bonne phrase et produit des licences valides', () => {
    const f = chiffrerCle(pemPrive, 'Une phrase secrète solide 2026');
    expect(JSON.stringify(f)).not.toContain('PRIVATE KEY');
    const pem = dechiffrerCle(f, 'Une phrase secrète solide 2026');
    expect(pem).toBe(pemPrive);
    const cle = signerLicence({ v: 1, empreinte: '35E2-E971-15E6-5394-38B9', client: 'TEST', emisLe: '2026-11-30', expireLe: null }, pem);
    expect(verifierLicence(cle, '35E2-E971-15E6-5394-38B9', pemPublic, '2026-11-30').valide).toBe(true);
  }, 20000);
  it('refuse une mauvaise phrase', () => {
    const f = chiffrerCle(pemPrive, 'Une phrase secrète solide 2026');
    expect(() => dechiffrerCle(f, 'mauvaise phrase secrète')).toThrow(/incorrecte/);
  }, 20000);
  it('détecte une clé privée qui ne correspond pas à la clé publique embarquée', () => {
    expect(clePubliqueEmbarquee()).toBe(CLE_PUBLIQUE_FOURNISSEUR.trim());
    expect(correspond(pemPrive, pemPublic)).toBe(true);
    expect(correspond(pemPrive, CLE_PUBLIQUE_FOURNISSEUR)).toBe(false);
  });
});
