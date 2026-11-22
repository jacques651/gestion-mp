// Sécurité — anti-bruteforce : tests de la règle
import { describe, it, expect } from 'vitest';
import { enregistrerEchec, minutesDeBlocageRestantes, messageBlocage, DUREE_BLOCAGE_MS, type EtatTentatives } from '@domain/rules/securite.rules';

describe('limitation des tentatives de connexion', () => {
  const t0 = 1_000_000;

  it('4 échecs : pas de blocage ; 5e échec : bloqué 15 minutes', () => {
    let e: EtatTentatives | undefined;
    for (let i = 0; i < 4; i++) e = enregistrerEchec(e, t0);
    expect(e).toEqual({ attempts: 4, blockedUntil: 0 });
    expect(minutesDeBlocageRestantes(e, t0)).toBe(0);
    e = enregistrerEchec(e, t0);
    expect(e.blockedUntil).toBe(t0 + DUREE_BLOCAGE_MS);
    expect(minutesDeBlocageRestantes(e, t0)).toBe(15);
    expect(minutesDeBlocageRestantes(e, t0 + 14 * 60_000 + 1)).toBe(1);
  });

  it('après la fin du blocage, le compteur repart de zéro', () => {
    const bloque = { attempts: 0, blockedUntil: t0 + DUREE_BLOCAGE_MS };
    expect(minutesDeBlocageRestantes(bloque, t0 + DUREE_BLOCAGE_MS)).toBe(0);
    expect(enregistrerEchec(bloque, t0 + DUREE_BLOCAGE_MS + 1)).toEqual({ attempts: 1, blockedUntil: 0 });
  });

  it('message', () => {
    expect(messageBlocage(15)).toBe('Trop de tentatives. Réessayez dans 15 minutes.');
    expect(messageBlocage(1)).toBe('Trop de tentatives. Réessayez dans 1 minute.');
  });
});
