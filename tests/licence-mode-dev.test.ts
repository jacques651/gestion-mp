// Partie 23 · Licence désactivée seulement en développement (« npm run dev », option --sans-licence)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LICENCE_DESACTIVEE } from '@backend/services/licence.service';

describe('Licence en mode développement', () => {
  it('reste exigée hors de « npm run dev » (tests, npm start, exécutable)', () => {
    expect(LICENCE_DESACTIVEE).toBe(false);
    const scripts = JSON.parse(readFileSync('backend/package.json', 'utf8')).scripts;
    expect(scripts.dev).toContain('--sans-licence');
    expect(scripts.start).not.toContain('--sans-licence');
  });
});
