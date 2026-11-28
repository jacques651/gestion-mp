// Partie 21.2 · GestionMP.exe : base à côté de l'exe, navigateur ouvert seulement dans l'exe, pas d'Intl (Node sans français)
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dateEnFrancais } from '@domain/utils/lettrePartie5';

const lire = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

describe('Exécutable Windows', () => {
  it('la base PGlite va dans data/ à côté de l’exécutable (process.pkg)', () => {
    const db = lire('backend/src/db/index.ts');
    expect(db).toContain('(process as { pkg?: unknown }).pkg');
    expect(db).toContain('path.dirname(process.execPath)');
    expect(db).toContain("fs.mkdirSync(dossierData, { recursive: true })");
  });
  it('navigateur ouvert seulement dans l’exécutable, après listen()', () => {
    const s = lire('backend/src/server.ts');
    // Partie 21.2 · ouverture sans shell (rundll32, repli cmd /c start) : fiable aussi au double-clic
    expect(s).toMatch(/if \(DANS_EXECUTABLE && process\.env\.GMP_SANS_NAVIGATEUR !== '1'\) ouvrirNavigateur\(`http:\/\/localhost:\$\{port\}`\)/);
    // 8080 pris par un autre programme : autre port ; exe déjà lancé depuis ce dossier : navigateur rouvert, base non rouverte
    expect(s).toContain('preparerExecutable');
    expect(s.indexOf('preparerExecutable()')).toBeLessThan(s.indexOf('await initDB()'));
    expect(s.indexOf('await app.listen(')).toBeLessThan(s.lastIndexOf('ouvrirNavigateur(`http'));
  });
  it('script de construction : CommonJS, ressources PGlite, polices PDF, pages et JAR emballés, cible Windows', () => {
    const b = lire('scripts/build-exe.mjs');
    for (const t of ["'dist/*.wasm'", "'dist/*.data'", "'public/**/*'", "'lib/*.jar'", "'node22-win-x64'", "require('./standard-fonts/$1.cjs')", 'GMP_ODL_JAR']) expect(b).toContain(t);
    // Node.js de base téléchargé avec reprise et empreinte vérifiée : jamais de compilation depuis les sources
    expect(b).toContain('preparerNodeDeBase');
    expect(b).toContain("'-C', '-'");
    expect(b).toContain('EXPECTED_HASHES');
    const bat = lire('build.bat');
    expect(bat).toContain('call npm run build');
    expect(bat).toContain('node scripts\\build-exe.mjs --cible node22-win-x64 --sortie GestionMP.exe');
    expect(bat).toMatch(/:echec[\s\S]*pause/);
  });
  it('aucune date formatée par Intl côté serveur (le Node de l’exe n’a pas le français)', () => {
    const fichiers: string[] = [];
    const parcourir = (d: string) => readdirSync(d).forEach((f) => {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) { if (f !== '__tests__') parcourir(p); } else if (p.endsWith('.ts')) fichiers.push(p);
    });
    for (const d of ['backend/src', 'shared/domain']) parcourir(fileURLToPath(new URL(`../${d}`, import.meta.url)));
    const fautifs = fichiers.filter((f) => /toLocale(Date|Time)?String\(|Intl\.DateTimeFormat/.test(readFileSync(f, 'utf8')));
    expect(fautifs).toEqual([]);
    expect(dateEnFrancais('2027-01-10')).toBe('10 janvier 2027');
    expect(dateEnFrancais('2026-08-01')).toBe('1 août 2026');
  });
  it('guide client présent', () => {
    expect(existsSync(new URL('../docs/GUIDE_EXE_CLIENT.md', import.meta.url))).toBe(true);
  });
});
