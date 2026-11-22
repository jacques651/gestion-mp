# Partie 26 — Installation de GESTION_MP chez un client (Windows, Docker Desktop)
# Usage (PowerShell, depuis le dossier du projet) :
#   powershell -ExecutionPolicy Bypass -File .\scripts\installer-client.ps1
#   options : -Destination D:\GESTION_MP   -SansDemo (pas de compte ni de données de démonstration)
param(
  [string]$Destination = 'C:\GESTION_MP',
  [switch]$SansDemo
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Url = 'http://localhost:8080'

function Etape($texte) { Write-Host "`n==> $texte" -ForegroundColor Cyan }
function Echec($texte) { Write-Host "`nERREUR : $texte" -ForegroundColor Red; exit 1 }

# Attend que le serveur réponde (jusqu'à $secondes)
function Attendre-Serveur([int]$secondes = 120) {
  for ($i = 0; $i -lt $secondes; $i += 3) {
    try { if ((Invoke-WebRequest "$Url/api/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { return $true } } catch { }
    Start-Sleep -Seconds 3
  }
  return $false
}

# 1. Docker Desktop doit être lancé
Etape 'Vérification de Docker Desktop'
# Windows PowerShell 5.1 : rediriger la sortie d'erreur d'une commande native sous « Stop » lève une erreur ; on l'évite ici
$ErrorActionPreference = 'Continue'
docker info *> $null
$codeDocker = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($codeDocker -ne 0) { Echec 'Docker Desktop ne répond pas. Lancez Docker Desktop, attendez qu''il soit prêt, puis relancez ce script.' }
Write-Host 'Docker Desktop est prêt.'

# 2. Copie du projet dans le dossier d'installation (si besoin)
$Source = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Etape "Installation dans $Destination"
if ($Source.TrimEnd('\') -ieq $Destination.TrimEnd('\')) {
  Write-Host 'Le projet est déjà dans le dossier d''installation.'
} elseif (Test-Path (Join-Path $Destination 'docker-compose.yml')) {
  Write-Host 'Une installation existe déjà : fichiers mis à jour (les données dans data\ sont conservées).'
}
if ($Source.TrimEnd('\') -ine $Destination.TrimEnd('\')) {
  # Exclusions : dépendances, données, sauvegardes et SURTOUT la clé privée du fournisseur de licences
  robocopy $Source $Destination /E /NFL /NDL /NJH /NJS /NP `
    /XD node_modules data sauvegardes licence-fournisseur .git playwright-report test-results dist public `
    /XF *.log | Out-Null
  if ($LASTEXITCODE -ge 8) { Echec "Copie impossible vers $Destination (code robocopy $LASTEXITCODE)." }
  Write-Host 'Fichiers copiés.'
}
New-Item -ItemType Directory -Force -Path (Join-Path $Destination 'data'), (Join-Path $Destination 'sauvegardes') | Out-Null
Set-Location $Destination

# 3. Construction et démarrage
Etape 'Construction et démarrage (premier lancement : quelques minutes)'
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Echec 'docker compose up a échoué. Consultez les messages ci-dessus.' }
if (-not (Attendre-Serveur)) { Echec "Le logiciel ne répond pas sur $Url. Voir : docker compose logs app" }

# 4. Compte administrateur et données de démonstration
if (-not $SansDemo) {
  Etape 'Création du compte administrateur et des données de démonstration'
  docker compose stop app | Out-Null
  docker compose run --rm app node backend/dist/scripts/seed-demo.js
  $codeSeed = $LASTEXITCODE
  docker compose start app | Out-Null
  if ($codeSeed -ne 0) { Echec 'Création des données de démonstration impossible.' }
  if (-not (Attendre-Serveur)) { Echec "Le logiciel ne répond pas sur $Url après la création des données." }
}

# 5. Empreinte du poste (pour la licence)
$empreinte = ''
try { $empreinte = (Invoke-RestMethod "$Url/api/licence/statut").empreinte } catch { }

Etape 'Terminé'
if ($SansDemo) {
  Write-Host "Installation terminée. Ouvrez $Url et créez le premier compte (il sera Administrateur)." -ForegroundColor Green
} else {
  Write-Host "Installation terminée. Ouvrez $Url. Identifiants par défaut : admin@admin.bf / Admin123! (à changer immédiatement)" -ForegroundColor Green
}
if ($empreinte) { Write-Host "Empreinte de ce poste à transmettre au fournisseur pour la licence : $empreinte" -ForegroundColor Yellow }

Start-Process $Url
