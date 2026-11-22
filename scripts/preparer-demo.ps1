# Partie 26 — Préparation du PC de démonstration GESTION_MP
# Usage (PowerShell, depuis le dossier du projet) :
#   powershell -ExecutionPolicy Bypass -File .\scripts\preparer-demo.ps1
# Effet : base remise à zéro, données de démonstration, mot de passe de démo, licence vérifiée,
#         lettre et dossier ZIP d'exemple copiés dans demo-sortie\ (pour la clé USB).
# Conservés d'une préparation à l'autre : data\installation-id (empreinte du poste), data\licence.key, data\jwt-secret.

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$Url = 'http://localhost:8080'
$Email = 'admin@admin.bf'
$MdpParDefaut = 'Admin123!'
$MdpDemo = 'Demo-GESTION-MP-2026!'
$Racine = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Data = Join-Path $Racine 'data'
$Sortie = Join-Path $Racine 'demo-sortie'
$AConserver = @('installation-id', 'licence.key', 'jwt-secret')

function Etape($texte) { Write-Host "`n==> $texte" -ForegroundColor Cyan }
function Echec($texte) { Write-Host "`nERREUR : $texte" -ForegroundColor Red; exit 1 }

# Appel JSON à l'API (UTF-8), avec jeton facultatif
function Api([string]$Methode, [string]$Chemin, $Corps = $null, [string]$Jeton = '') {
  $entetes = @{}
  if ($Jeton) { $entetes['Authorization'] = "Bearer $Jeton" }
  $params = @{ Method = $Methode; Uri = "$Url$Chemin"; Headers = $entetes; ContentType = 'application/json; charset=utf-8' }
  if ($null -ne $Corps) { $params['Body'] = [System.Text.Encoding]::UTF8.GetBytes(($Corps | ConvertTo-Json -Compress)) }
  return Invoke-RestMethod @params
}

# Attend que le serveur réponde
function Attendre-Serveur([int]$secondes = 120) {
  for ($i = 0; $i -lt $secondes; $i += 3) {
    try { if ((Invoke-WebRequest "$Url/api/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) { return } } catch { }
    Start-Sleep -Seconds 3
  }
  Echec "Le logiciel ne répond pas sur $Url. Voir : docker compose logs app"
}

Set-Location $Racine

# 1. Docker Desktop
Etape 'Vérification de Docker Desktop'
# Windows PowerShell 5.1 : rediriger la sortie d'erreur d'une commande native sous « Stop » lève une erreur ; on l'évite ici
$ErrorActionPreference = 'Continue'
docker info *> $null
$codeDocker = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
if ($codeDocker -ne 0) { Echec 'Docker Desktop ne répond pas. Lancez-le, attendez qu''il soit prêt, puis relancez ce script.' }

# 2. Remise à zéro des données (conteneur arrêté pour libérer la base)
Etape 'Remise à zéro des données de démonstration'
docker compose down | Out-Null
if (Test-Path $Data) {
  Get-ChildItem $Data -Force | Where-Object { $AConserver -notcontains $_.Name } | Remove-Item -Recurse -Force
  Write-Host "Données supprimées (conservés : $($AConserver -join ', '))."
} else {
  New-Item -ItemType Directory -Path $Data | Out-Null
}

# 3. Construction et démarrage
Etape 'Construction et démarrage'
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { Echec 'docker compose up a échoué.' }
Attendre-Serveur

# 4. Données de démonstration
Etape 'Création des données de démonstration'
npm run seed:demo:docker
if ($LASTEXITCODE -ne 0) { Echec 'npm run seed:demo:docker a échoué (Node.js est-il installé ?).' }
Attendre-Serveur

# 5. Mot de passe de démonstration (remplace le mot de passe par défaut)
Etape 'Mot de passe de démonstration'
try {
  $connexion = Api POST '/api/auth/login' @{ email = $Email; motDePasse = $MdpParDefaut }
} catch { Echec "Connexion $Email impossible avec le mot de passe par défaut : $($_.Exception.Message)" }
$jeton = (Api PUT '/api/auth/mot-de-passe' @{ actuel = $MdpParDefaut; nouveau = $MdpDemo } $connexion.token).token
Write-Host "Mot de passe de $Email changé."

# 6. Licence (conservée d'une préparation à l'autre ; sinon émise si la clé privée du fournisseur est sur ce PC)
Etape 'Licence'
$statut = Api GET '/api/licence/statut'
if ($statut.active) {
  Write-Host "Licence active : $($statut.message)."
} elseif ((Test-Path (Join-Path $Racine 'licence-fournisseur\cle-privee.pem')) -and (Get-Command node -ErrorAction SilentlyContinue)) {
  $sortieCle = node scripts/licence/generer-licence.mjs --empreinte $statut.empreinte --client "PC de démonstration GESTION_MP"
  $cle = ($sortieCle | Where-Object { $_ -match '^GMP1-' } | Select-Object -First 1)
  if (-not $cle) { Echec 'Génération de la licence de démonstration impossible.' }
  $statut = Api POST '/api/licence/activer' @{ cle = $cle.Trim() } $jeton
  Write-Host "Licence de démonstration activée (poste $($statut.empreinte))."
} else {
  Write-Host "Licence NON activée. Empreinte de ce poste : $($statut.empreinte)" -ForegroundColor Yellow
  Write-Host 'Générez une clé sur le PC fournisseur (npm run licence:generer) puis activez-la dans « Gérer ma licence ».' -ForegroundColor Yellow
}

# 7. Fichiers d'exemple pour la clé USB (lettre + dossier ZIP du marché AOO N°2026-042)
if ($statut.active) {
  Etape 'Fichiers d''exemple pour la clé USB'
  New-Item -ItemType Directory -Force -Path $Sortie | Out-Null
  $marche = (Api GET '/api/marches' $null $jeton) | Where-Object { $_.numeroDao -eq 'AOO N°2026-042' } | Select-Object -First 1
  if ($marche) {
    $entetes = @{ Authorization = "Bearer $jeton" }
    Invoke-WebRequest "$Url/api/marches/$($marche.id)/dossier-complet" -Headers $entetes -OutFile (Join-Path $Sortie 'dossier-soumission-AOO_N2026-042.zip') -UseBasicParsing
    Invoke-WebRequest "$Url/api/marches/$($marche.id)/lettre-soumission" -Headers $entetes -OutFile (Join-Path $Sortie 'lettre-soumission-AOO_N2026-042.pdf') -UseBasicParsing
    Write-Host "Copiez le dossier $Sortie sur la clé USB."
  }
}

Etape 'Terminé'
Write-Host "PC de démonstration prêt. Connectez-vous avec $Email / $MdpDemo" -ForegroundColor Green
Start-Process $Url
