# Partie 21.2 du manuel : installation hors ligne depuis un kit, donnees conservees sur le disque du client.
[CmdletBinding()]
param(
  [string]$Destination = 'C:\GESTION_MP',
  [switch]$Demonstration,
  [switch]$SansNavigateur,
  [ValidateRange(10, 900)][int]$DelaiSecondes = 180
)

$ErrorActionPreference = 'Stop'
$Url = 'http://localhost:8080'

function Invoke-DockerClient([string[]]$ArgumentsDocker) {
  & docker @ArgumentsDocker
  if ($LASTEXITCODE -ne 0) { throw "Echec Docker : $($ArgumentsDocker -join ' ') (code $LASTEXITCODE)." }
}

try {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Installez Docker Desktop puis relancez ce script.' }
  # Verifier le moteur, pas uniquement la presence du programme Docker Desktop.
  $moteur = & docker info --format '{{.OSType}}'
  if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop ne repond pas. Lancez-le et attendez que le moteur soit pret.' }
  if ($moteur -ne 'linux') { throw 'Activez les conteneurs Linux dans Docker Desktop.' }
  Invoke-DockerClient -ArgumentsDocker @('compose', 'version')

  foreach ($nom in @('gestion-mp.tar', 'gestion-mp.sha256', 'docker-compose.yml', 'data')) {
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $nom))) { throw "Kit incomplet : $nom absent." }
  }
  $archive = Join-Path $PSScriptRoot 'gestion-mp.tar'
  $attendu = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'gestion-mp.sha256') -Raw).Trim()
  if ($attendu -notmatch '^[0-9a-fA-F]{64}$' -or (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $attendu) {
    throw 'Archive Docker incomplete ou corrompue. Recreez le kit.'
  }

  $installation = [System.IO.Path]::GetFullPath($Destination).TrimEnd('\')
  $kit = [System.IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\')
  if ($installation -eq [System.IO.Path]::GetPathRoot($installation).TrimEnd('\') -or
      $installation -eq $kit -or $installation.StartsWith($kit + '\', [StringComparison]::OrdinalIgnoreCase)) {
    throw 'Choisissez un dossier local distinct du kit et de la racine du disque.'
  }
  $donnees = Join-Path $installation 'data'
  # Eviter d'arreter par erreur une installation situee dans un autre dossier de la machine.
  $conteneurs = @(& docker ps -a --filter 'name=^/gestion-mp$' --format '{{.Names}}')
  if ($LASTEXITCODE -ne 0) { throw 'Impossible de verifier les conteneurs existants.' }
  if ($conteneurs -contains 'gestion-mp') {
    $dossierExistant = & docker inspect gestion-mp --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
    if ($LASTEXITCODE -ne 0 -or $dossierExistant.TrimEnd('\') -ine $installation) {
      throw 'Une autre installation utilise le conteneur gestion-mp. Relancez avec son dossier -Destination ou utilisez un autre PC.'
    }
    if (-not (Test-Path -LiteralPath (Join-Path $installation 'docker-compose.yml'))) { throw 'Le fichier Compose de l''installation existante est introuvable.' }
  }
  $donneesExistantes = (Test-Path -LiteralPath $donnees) -and @(Get-ChildItem -LiteralPath $donnees -Force).Count -gt 0
  $donneesLivrees = @(Get-ChildItem -LiteralPath (Join-Path $kit 'data') -Force).Count -gt 0
  if ($Demonstration -and ($donneesExistantes -or $donneesLivrees)) { throw 'La demonstration est reservee a une installation sans donnees.' }

  Write-Host 'Chargement de l''image Docker...' -ForegroundColor Cyan
  Invoke-DockerClient -ArgumentsDocker @('load', '-i', $archive)
  $plateforme = & docker image inspect gestion-mp:latest --format '{{.Os}}/{{.Architecture}}'
  if ($LASTEXITCODE -ne 0 -or $plateforme -ne 'linux/amd64') { throw 'Le kit doit contenir l''image gestion-mp:latest pour Linux x64.' }

  New-Item -ItemType Directory -Force -Path $installation | Out-Null
  $compose = Join-Path $installation 'docker-compose.yml'
  $argumentsCompose = @('compose', '--project-name', 'gestion_mp', '--project-directory', $installation, '-f', $compose)
  # Arreter avec l'ancienne configuration avant de remplacer le fichier Compose.
  if (Test-Path -LiteralPath $compose) { Invoke-DockerClient -ArgumentsDocker ($argumentsCompose + @('down')) }
  if ($donneesExistantes) {
    $sauvegarde = Join-Path $installation ('sauvegardes\data_' + (Get-Date -Format 'yyyyMMdd_HHmmss_fff'))
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $sauvegarde) | Out-Null
    Copy-Item -LiteralPath $donnees -Destination $sauvegarde -Recurse
    Write-Host "Sauvegarde a froid : $sauvegarde"
  } else {
    New-Item -ItemType Directory -Force -Path $donnees | Out-Null
    Get-ChildItem -LiteralPath (Join-Path $kit 'data') -Force | Copy-Item -Destination $donnees -Recurse
  }
  Copy-Item -LiteralPath (Join-Path $kit 'docker-compose.yml') -Destination $compose -Force
  if (-not $donneesExistantes) { Invoke-DockerClient -ArgumentsDocker ($argumentsCompose + @('down')) }

  if ($Demonstration) {
    # Le seed existant ferme PGlite avant le demarrage du serveur, sans lancer l'OCR.
    Invoke-DockerClient -ArgumentsDocker ($argumentsCompose + @('run', '--rm', '--no-deps', '--pull', 'never', '--entrypoint', 'node', 'app', 'backend/dist/scripts/seed-demo.js'))
  }
  Invoke-DockerClient -ArgumentsDocker ($argumentsCompose + @('up', '-d', '--no-build', '--pull', 'never'))

  $fin = (Get-Date).AddSeconds($DelaiSecondes)
  $pret = $false
  while ((Get-Date) -lt $fin) {
    try {
      $sante = Invoke-RestMethod "$Url/api/health" -TimeoutSec 3
      if ($sante.status -eq 'ok') { $pret = $true; break }
    } catch { }
    Start-Sleep -Seconds 2
  }
  if (-not $pret) { throw "L'application ne repond pas. Diagnostic : docker compose --project-name gestion_mp --project-directory `"$installation`" -f `"$compose`" logs --tail 100 app" }

  Write-Host "GESTION_MP est disponible : $Url" -ForegroundColor Green
  if ($Demonstration) {
    Write-Host 'Identifiants de demonstration : admin@admin.bf / Admin123! (changement obligatoire a la connexion).'
  } elseif ($donneesExistantes -or $donneesLivrees) {
    Write-Host 'Connexion : utilisez les identifiants du compte client existant. Aucun mot de passe n''a ete modifie.'
  } else {
    Write-Host 'Premier acces : cliquez sur Creer un compte. Le premier compte devient Administrateur.'
    Write-Host 'Choisissez les identifiants du client ; aucun mot de passe par defaut n''est cree.'
  }
  try {
    $licence = Invoke-RestMethod "$Url/api/licence/statut" -TimeoutSec 5
    Write-Host "Empreinte a transmettre au fournisseur : $($licence.empreinte)"
  } catch { Write-Warning 'Consultez la page Licence pour relever l''empreinte du poste.' }
  if (-not $SansNavigateur) { Start-Process $Url }
} catch {
  Write-Host "ERREUR : $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
