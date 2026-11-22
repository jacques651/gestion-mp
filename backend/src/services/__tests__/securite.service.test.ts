// Partie 22.1 — Tests du hachage et des jetons
import { describe, it, expect } from 'vitest';
import { hasherMotDePasse, verifierMotDePasse, signerJeton, verifierJeton, BCRYPT_ROUNDS } from '@backend/services/securite.service';

describe('hasherMotDePasse / verifierMotDePasse', () => {
  it('produit un hachage bcrypt (>= 10 rounds) différent du mot de passe', async () => {
    const h = await hasherMotDePasse('MotDePasse!2026');
    expect(h).not.toContain('MotDePasse');
    expect(h).toMatch(/^\$2[aby]\$\d{2}\$/);
    expect(Number(h.split('$')[2])).toBeGreaterThanOrEqual(10);
    expect(BCRYPT_ROUNDS).toBeGreaterThanOrEqual(10);
  });
  it('accepte le bon mot de passe et refuse un mauvais', async () => {
    const h = await hasherMotDePasse('secret-123');
    expect(await verifierMotDePasse('secret-123', h)).toBe(true);
    expect(await verifierMotDePasse('secret-124', h)).toBe(false);
  });
  it('deux hachages du même mot de passe diffèrent (sel aléatoire)', async () => {
    expect(await hasherMotDePasse('abc12345')).not.toBe(await hasherMotDePasse('abc12345'));
  });
});

describe('signerJeton / verifierJeton', () => {
  const u = { userId: 1, entrepriseId: 7, role: 'SOUMISSIONNAIRE' as const };
  it('aller-retour', () => {
    expect(verifierJeton(signerJeton(u, 's1'), 's1')).toEqual(u);
  });
  it('rejette un jeton signé avec une autre clé ou altéré', () => {
    const j = signerJeton(u, 's1');
    expect(verifierJeton(j, 's2')).toBeNull();
    expect(verifierJeton(j.slice(0, -2) + 'xx', 's1')).toBeNull();
    expect(verifierJeton('nimporte-quoi', 's1')).toBeNull();
  });
});
