// Partie 21.2 du manuel : executer le lanceur avec Docker simule, sans toucher aux conteneurs reels.
import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dossiers: string[] = [];
afterEach(() => dossiers.splice(0).forEach((dossier) => rmSync(dossier, { recursive: true, force: true })));

function executer(options: { existant?: boolean; corrompu?: boolean; echecChargement?: boolean } = {}) {
  const racine = mkdtempSync(path.join(tmpdir(), 'gmp-kit-test-'));
  dossiers.push(racine);
  const kit = path.join(racine, 'kit');
  const installation = path.join(racine, 'installation');
  mkdirSync(path.join(kit, 'data'), { recursive: true });
  const script = path.join(kit, 'Lancer_GESTION_MP.ps1');
  copyFileSync(new URL('../scripts/Lancer_GESTION_MP.ps1', import.meta.url), script);
  copyFileSync(new URL('../docker-compose.yml', import.meta.url), path.join(kit, 'docker-compose.yml'));
  writeFileSync(path.join(kit, 'gestion-mp.tar'), 'image de test');
  writeFileSync(path.join(kit, 'gestion-mp.sha256'), options.corrompu ? '0'.repeat(64) : createHash('sha256').update('image de test').digest('hex'));
  writeFileSync(path.join(kit, 'data', 'contenu.txt'), 'donnees du kit');
  if (options.existant) {
    mkdirSync(path.join(installation, 'data'), { recursive: true });
    writeFileSync(path.join(installation, 'data', 'contenu.txt'), 'donnees du client');
    copyFileSync(path.join(kit, 'docker-compose.yml'), path.join(installation, 'docker-compose.yml'));
  }
  const journal = path.join(racine, 'commandes.txt');
  const resultat = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `
    Import-Module "$PSHOME\\Modules\\Microsoft.PowerShell.Utility\\Microsoft.PowerShell.Utility.psd1"
    function docker {
      Add-Content -LiteralPath $env:GMP_TEST_JOURNAL -Value ($args -join ' ')
      $global:LASTEXITCODE = 0
      if ($args[0] -eq 'info') { 'linux' }
      elseif ($args[0] -eq 'load' -and $env:GMP_TEST_ECHEC -eq 'oui') { $global:LASTEXITCODE = 7 }
      elseif ($args[0] -eq 'image') { 'linux/amd64' }
    }
    function Invoke-RestMethod { @{ status = 'ok'; empreinte = 'TEST' } }
    & $env:GMP_TEST_SCRIPT -Destination $env:GMP_TEST_DESTINATION -SansNavigateur
  `], {
    encoding: 'utf8', timeout: 30_000,
    env: { ...process.env, GMP_TEST_SCRIPT: script, GMP_TEST_DESTINATION: installation, GMP_TEST_JOURNAL: journal, GMP_TEST_ECHEC: options.echecChargement ? 'oui' : 'non' },
  });
  const commandes = existsSync(journal) ? readFileSync(journal, 'utf8') : '';
  return { resultat, commandes, installation };
}

describe.skipIf(process.platform !== 'win32')('Kit de deploiement Windows', () => {
  it('exporte un kit minimal avec son empreinte SHA256 sans copier les donnees du developpeur', () => {
    const racine = mkdtempSync(path.join(tmpdir(), 'gmp-export-test-'));
    dossiers.push(racine);
    mkdirSync(path.join(racine, 'scripts'));
    mkdirSync(path.join(racine, 'docs'));
    mkdirSync(path.join(racine, 'data'));
    writeFileSync(path.join(racine, 'data', 'confidentiel.txt'), 'ne pas livrer');
    for (const fichier of ['Lancer_GESTION_MP.ps1', 'Preparer_Kit_Client.ps1']) {
      copyFileSync(new URL(`../scripts/${fichier}`, import.meta.url), path.join(racine, 'scripts', fichier));
    }
    copyFileSync(new URL('../docker-compose.yml', import.meta.url), path.join(racine, 'docker-compose.yml'));
    copyFileSync(new URL('../docs/GUIDE_DEPLOIEMENT_CLIENT.md', import.meta.url), path.join(racine, 'docs', 'GUIDE_DEPLOIEMENT_CLIENT.md'));
    const kit = path.join(racine, 'kit');
    const resultat = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `
      Import-Module "$PSHOME\\Modules\\Microsoft.PowerShell.Utility\\Microsoft.PowerShell.Utility.psd1"
      function docker {
        $global:LASTEXITCODE = 0
        if ($args[0] -eq 'info') { 'linux' }
        elseif ($args[0] -eq 'image') { 'linux/amd64' }
        elseif ($args[0] -eq 'save') { [System.IO.File]::WriteAllText($args[2], 'image exportee') }
      }
      & $env:GMP_TEST_SCRIPT -Destination $env:GMP_TEST_DESTINATION
    `], { encoding: 'utf8', timeout: 30_000, env: { ...process.env, GMP_TEST_SCRIPT: path.join(racine, 'scripts', 'Preparer_Kit_Client.ps1'), GMP_TEST_DESTINATION: kit } });
    expect(resultat.status, resultat.stdout + resultat.stderr).toBe(0);
    expect(readFileSync(path.join(kit, 'gestion-mp.sha256'), 'utf8').trim().toLowerCase()).toBe(createHash('sha256').update('image exportee').digest('hex'));
    expect(existsSync(path.join(kit, 'data', 'confidentiel.txt'))).toBe(false);
    expect(existsSync(path.join(kit, 'Lancer_GESTION_MP.ps1'))).toBe(true);
    expect(existsSync(path.join(kit, 'GUIDE_DEPLOIEMENT_CLIENT.md'))).toBe(true);
  });

  it('installe hors ligne et attend le serveur sans lancer de navigateur pendant le test', () => {
    const { resultat, commandes, installation } = executer();
    expect(resultat.status, resultat.stdout + resultat.stderr).toBe(0);
    expect(commandes).toContain('compose version');
    expect(commandes).toContain('load -i');
    expect(commandes).toContain('up -d --no-build --pull never');
    expect(commandes.indexOf('down')).toBeLessThan(commandes.indexOf('up -d'));
    expect(readFileSync(path.join(installation, 'data', 'contenu.txt'), 'utf8')).toBe('donnees du kit');
  });

  it('sauvegarde les donnees existantes apres arret sans les remplacer par celles du kit', () => {
    const { resultat, installation } = executer({ existant: true });
    expect(resultat.status, resultat.stdout + resultat.stderr).toBe(0);
    expect(readFileSync(path.join(installation, 'data', 'contenu.txt'), 'utf8')).toBe('donnees du client');
    expect(existsSync(path.join(installation, 'sauvegardes'))).toBe(true);
  });

  it('refuse une archive corrompue avant tout chargement ou arret', () => {
    const { resultat, commandes } = executer({ corrompu: true });
    expect(resultat.status).toBe(1);
    expect(commandes).not.toContain('load -i');
    expect(commandes).not.toContain('down');
  });

  it('interrompt le deploiement si Docker refuse de charger l’image', () => {
    const { resultat, commandes } = executer({ echecChargement: true });
    expect(resultat.status).toBe(1);
    expect(commandes).toContain('load -i');
    expect(commandes).not.toContain('down');
    expect(commandes).not.toContain('up -d');
  });
});
