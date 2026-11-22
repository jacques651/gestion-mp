# Partie 21.2 du manuel : script unique de GESTION_MP (lance par GESTION_MP.bat)
# Menu : demarrer (choix par defaut), mettre a jour, installer l'OCR, arreter, journal.
# Fonctionne dans le dossier des sources (construction de l'image) comme dans un kit client (gestion-mp.tar).
param([ValidateSet('', '1', '2', '3', '4', '5')][string]$Choix = '')
$ErrorActionPreference = 'Continue'
$Racine = Split-Path -Parent $PSScriptRoot
$Url = 'http://localhost:8080'
$Kit = Join-Path $Racine 'gestion-mp.tar'
$Host.UI.RawUI.WindowTitle = 'GESTION_MP'
Set-Location -LiteralPath $Racine

function Etape($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Pause-Fin { Write-Host "`nAppuyez sur Entree pour fermer..."; [void](Read-Host) }
function Echec($t) { Write-Host "`nERREUR : $t" -ForegroundColor Red; Pause-Fin; exit 1 }
function Docker-Pret { docker info --format '{{.OSType}}' 2>$null | Out-Null; return $LASTEXITCODE -eq 0 }
function Image-Presente { docker image inspect gestion-mp:latest *> $null; return $LASTEXITCODE -eq 0 }
function Image-AvecOcr { docker run --rm --entrypoint test gestion-mp:latest -x /opt/ocr/bin/opendataloader-pdf-hybrid *> $null; return $LASTEXITCODE -eq 0 }

# ---------------------------------------------------------------------------------------------
# Menu : sans touche pendant 5 secondes, on demarre
# ---------------------------------------------------------------------------------------------
function Lire-Choix {
  Clear-Host
  Write-Host '=============================================' -ForegroundColor DarkGreen
  Write-Host '              GESTION_MP' -ForegroundColor Green
  Write-Host '=============================================' -ForegroundColor DarkGreen
  Write-Host '  1. Demarrer le logiciel            (par defaut)'
  Write-Host '  2. Mettre a jour (reconstruire apres modification du code)'
  Write-Host '  3. Installer l''OCR (DAO scannes : image avec OCR, plusieurs heures la 1re fois)'
  Write-Host '  4. Arreter le logiciel'
  Write-Host '  5. Afficher le journal (diagnostic)'
  Write-Host ''
  Write-Host 'Votre choix (1 a 5). Demarrage automatique dans 5 s : ' -NoNewline
  $fin = (Get-Date).AddSeconds(5)
  while ((Get-Date) -lt $fin) {
    if ([Console]::KeyAvailable) {
      $c = [Console]::ReadKey($true).KeyChar
      if ('12345'.Contains([string]$c)) { Write-Host $c; return [string]$c }
      if ($c -eq [char]13) { Write-Host '1'; return '1' }
    }
    Start-Sleep -Milliseconds 100
  }
  Write-Host '1'; return '1'
}

# ---------------------------------------------------------------------------------------------
# Docker Desktop : installe et demarre (lance automatiquement, 3 minutes au plus)
# ---------------------------------------------------------------------------------------------
function Assurer-Docker {
  Etape 'Verification de Docker'
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Echec 'Docker Desktop n''est pas installe. Telechargez-le sur https://www.docker.com/products/docker-desktop/ puis relancez.'
  }
  if (-not (Docker-Pret)) {
    $exe = @("$env:ProgramFiles\Docker\Docker\Docker Desktop.exe", "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe",
             "$env:LOCALAPPDATA\Docker\Docker Desktop.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $exe) { Echec 'Docker Desktop est introuvable. Lancez-le manuellement puis relancez.' }
    Write-Host '    Demarrage de Docker Desktop (jusqu''a 3 minutes)' -NoNewline
    Start-Process -FilePath $exe
    $fin = (Get-Date).AddMinutes(3)
    while (-not (Docker-Pret)) {
      if ((Get-Date) -gt $fin) { Write-Host ''; Echec 'Docker Desktop ne repond pas. Ouvrez-le, attendez « Engine running », puis relancez.' }
      Write-Host '.' -NoNewline; Start-Sleep -Seconds 5
    }
    Write-Host ''
  }
  Write-Host '    Docker est pret.' -ForegroundColor Green
}

# ---------------------------------------------------------------------------------------------
# Image : chargee depuis le kit client, ou construite depuis les sources
# ---------------------------------------------------------------------------------------------
function Construire([bool]$avecOcr) {
  if (-not (Test-Path (Join-Path $Racine 'Dockerfile'))) { Echec 'Sources absentes (Dockerfile) : la reconstruction se fait sur le poste du fournisseur.' }
  if ($avecOcr) {
    Etape 'Construction AVEC OCR (plusieurs Go a telecharger ; en cas de coupure, relancez : la reprise est automatique)'
    docker compose build --progress=plain
  } else {
    Etape 'Construction de l''image (sans OCR, quelques minutes)'
    docker compose build --build-arg AVEC_OCR=0
  }
  if ($LASTEXITCODE -ne 0) { Echec 'La construction a echoue. Lisez les messages ci-dessus (connexion Internet ?).' }
}

function Assurer-Image {
  if (Image-Presente) { return }
  if (Test-Path $Kit) {
    Etape 'Chargement de l''image depuis le kit (gestion-mp.tar)'
    $empreinte = Join-Path $Racine 'gestion-mp.sha256'
    if (Test-Path $empreinte) {
      $attendu = (Get-Content -LiteralPath $empreinte -Raw).Trim()
      if ((Get-FileHash -LiteralPath $Kit -Algorithm SHA256).Hash -ne $attendu) { Echec 'Archive gestion-mp.tar corrompue ou incomplete. Recopiez le kit.' }
    }
    docker load -i $Kit
    if ($LASTEXITCODE -ne 0) { Echec 'Chargement de l''image impossible.' }
  } else {
    Construire $false
  }
}

# ---------------------------------------------------------------------------------------------
# Demarrage, attente du serveur, navigateur
# ---------------------------------------------------------------------------------------------
function Demarrer {
  Etape 'Demarrage de GESTION_MP'
  New-Item -ItemType Directory -Force -Path (Join-Path $Racine 'data') | Out-Null
  docker compose up -d --no-build
  if ($LASTEXITCODE -ne 0) { Echec 'Le demarrage a echoue. Choisissez 5 (journal) pour le diagnostic.' }
  Write-Host '    Attente du serveur' -NoNewline
  $fin = (Get-Date).AddMinutes(2)
  while ((Get-Date) -lt $fin) {
    try { if ((Invoke-WebRequest "$Url/api/health" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200) {
      Write-Host ''
      Write-Host "`nGESTION_MP est disponible : $Url" -ForegroundColor Green
      Start-Process $Url
      Write-Host 'Cette fenetre se ferme dans 5 secondes. Le logiciel continue de tourner en arriere-plan.'
      Start-Sleep -Seconds 5
      return
    } } catch { }
    Write-Host '.' -NoNewline; Start-Sleep -Seconds 2
  }
  Write-Host ''
  Echec "Le logiciel ne repond pas sur $Url. Relancez et choisissez 5 (journal)."
}

# ---------------------------------------------------------------------------------------------
# Programme principal
# ---------------------------------------------------------------------------------------------
if (-not $Choix) { $Choix = Lire-Choix }
Assurer-Docker
switch ($Choix) {
  '1' { Assurer-Image; Demarrer }
  '2' {
    # On conserve l'OCR s'il etait deja dans l'image
    $ocr = (Image-Presente) -and (Image-AvecOcr)
    if ($ocr) { Write-Host '    L''image actuelle contient l''OCR : il est conserve.' }
    Construire $ocr; Demarrer
  }
  '3' { Construire $true; Demarrer }
  '4' {
    Etape 'Arret de GESTION_MP'
    docker compose stop
    Write-Host '    Logiciel arrete. Les donnees sont conservees dans le dossier data.' -ForegroundColor Green
    Start-Sleep -Seconds 3
  }
  '5' { Etape 'Journal (100 dernieres lignes)'; docker compose logs --tail 100 app; Pause-Fin }
}
