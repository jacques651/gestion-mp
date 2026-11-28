// Partie 21.2 · Lancement de GestionMP.exe : double-clic ou invite de commandes, ouverture du navigateur
import { describe, it, expect } from 'vitest';
import { bandeauDemarrage, commandeNavigateur, estDoubleClic } from '@backend/lancement';

describe('Détection du double-clic', () => {
  it('cmd.exe (PROMPT présent, TTY) : mode console, logs inchangés', () => {
    expect(estDoubleClic({ PROMPT: '$P$G' }, true, true)).toBe(false);
  });
  it('Explorateur (pas de PROMPT) ou pas de terminal : mode double-clic', () => {
    expect(estDoubleClic({}, true, true)).toBe(true);
    expect(estDoubleClic({ PROMPT: '$P$G' }, false, true)).toBe(true);
  });
  it('hors exécutable (développement, tests) ou forçage GMP_MODE_CONSOLE=1 : jamais', () => {
    expect(estDoubleClic({}, false, false)).toBe(false);
    expect(estDoubleClic({ GMP_MODE_CONSOLE: '1' }, false, true)).toBe(false);
  });
});

describe('Navigateur et message', () => {
  it('Windows : rundll32 sans shell (chemins avec espaces sans risque) ; macOS et Linux', () => {
    expect(commandeNavigateur('http://localhost:8081', 'win32')).toEqual({ commande: 'rundll32.exe', args: ['url.dll,FileProtocolHandler', 'http://localhost:8081'] });
    expect(commandeNavigateur('http://localhost:8080', 'darwin').commande).toBe('open');
    expect(commandeNavigateur('http://localhost:8080', 'linux').commande).toBe('xdg-open');
  });
  it('bandeau : démarré, adresse, ne pas fermer', () => {
    const b = bandeauDemarrage('http://localhost:8080');
    for (const t of ["GESTION_MP est démarré. Le navigateur va s'ouvrir.", 'http://localhost:8080', 'Ne fermez pas cette fenêtre']) expect(b).toContain(t);
  });
});
