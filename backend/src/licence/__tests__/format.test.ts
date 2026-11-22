// Partie 23.1 — Tests des clés de licence
import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import { signerLicence, verifierLicence, formaterEmpreinte, type ContenuLicence } from '@backend/licence/format';

const paire = () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  return {
    prive: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
    public: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
  };
};
const fournisseur = paire();
const EMPREINTE = '35E2-E971-15E6-5394-38B9';
const contenu = (p: Partial<ContenuLicence> = {}): ContenuLicence =>
  ({ v: 1, empreinte: EMPREINTE, client: 'BURKINA TECH SARL', emisLe: '2026-11-13', expireLe: '2027-11-13', ...p });

describe('licence', () => {
  it('clé valide pour ce poste', () => {
    const cle = signerLicence(contenu(), fournisseur.prive);
    expect(cle.startsWith('GMP1-')).toBe(true);
    const r = verifierLicence(cle, EMPREINTE, fournisseur.public, '2026-12-01');
    expect(r).toMatchObject({ valide: true, licence: { client: 'BURKINA TECH SARL' } });
  });
  it('tolère les espaces et retours à la ligne collés avec la clé', () => {
    const cle = signerLicence(contenu(), fournisseur.prive);
    expect(verifierLicence(`  ${cle.slice(0, 20)}\n${cle.slice(20)} `, EMPREINTE, fournisseur.public, '2026-12-01').valide).toBe(true);
  });
  it('refuse une clé émise pour un autre poste', () => {
    const r = verifierLicence(signerLicence(contenu(), fournisseur.prive), 'AAAA-BBBB-CCCC-DDDD-EEEE', fournisseur.public, '2026-12-01');
    expect(r).toMatchObject({ valide: false });
    expect(!r.valide && r.raison).toContain('autre poste');
  });
  it('refuse une licence expirée, accepte une licence perpétuelle', () => {
    expect(verifierLicence(signerLicence(contenu(), fournisseur.prive), EMPREINTE, fournisseur.public, '2027-11-14').valide).toBe(false);
    expect(verifierLicence(signerLicence(contenu({ expireLe: null }), fournisseur.prive), EMPREINTE, fournisseur.public, '2040-01-01').valide).toBe(true);
  });
  it('refuse une clé signée par une autre clé privée ou modifiée', () => {
    const pirate = paire();
    expect(verifierLicence(signerLicence(contenu(), pirate.prive), EMPREINTE, fournisseur.public, '2026-12-01').valide).toBe(false);
    const cle = signerLicence(contenu(), fournisseur.prive);
    const [, corps] = cle.split('GMP1-');
    const [c, s] = corps.split('.');
    const modifie = Buffer.from(JSON.stringify({ ...contenu(), expireLe: null })).toString('base64url');
    expect(verifierLicence(`GMP1-${modifie}.${s}`, EMPREINTE, fournisseur.public, '2026-12-01').valide).toBe(false);
    expect(c).not.toBe(modifie);
  });
  it('refuse un format inconnu', () => {
    expect(verifierLicence('GC2-abc', EMPREINTE, fournisseur.public, '2026-12-01').valide).toBe(false);
  });
  it("formate l'empreinte", () => {
    expect(formaterEmpreinte(Buffer.from('35e2e97115e6539438b9', 'hex'))).toBe(EMPREINTE);
  });
});
