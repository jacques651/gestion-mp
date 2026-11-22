# Partie 21.2 du manuel : preparation du KIT PORTABLE (sans Docker) sur le poste du fournisseur (Windows 64 bits)
# Le kit contient Node.js et Java portables, le logiciel compile et ses dependances : rien a installer chez le client.
#
# Utilisation, dans le dossier GESTION_MP :
#   powershell -ExecutionPolicy Bypass -File scripts\Preparer_Kit_Portable.ps1
#   ... -Destination H:\Kit_Portable_GESTION_MP   (directement sur la cle USB)
# Connexion Internet necessaire pendant la preparation seulement (environ 80 Mo, mis en cache pour les fois suivantes).
param(
  [string]$Destination = '',
  [switch]$SansCompilation    # reutilise backend\dist et backend\public deja compiles
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'      # Invoke-WebRequest est tres lent avec la barre de progression
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Projet = Split-Path -Parent $PSScriptRoot
if (-not $Destination) { $Destination = Join-Path $Projet 'Kit_Portable_GESTION_MP' }
$Kit = [System.IO.Path]::GetFullPath($Destination).TrimEnd('\')
$Cache = Join-Path $Projet '.cache-kit'

# Telechargement avec curl.exe (inclus dans Windows 10/11) : progression visible, reprise apres coupure (-C -),
# nouvelles tentatives automatiques. Repli sur Invoke-WebRequest si curl.exe est absent.
function Telecharger([string]$url, [string]$fichier) {
  if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
    for ($essai = 1; $essai -le 10; $essai++) {
      & curl.exe -L -C - --retry 5 --retry-delay 5 --speed-limit 500 --speed-time 60 -o $fichier $url
      if ($LASTEXITCODE -eq 0) { return }
      Write-Host "    Coupure (code $LASTEXITCODE), reprise $essai/10..." -ForegroundColor Yellow
      Start-Sleep -Seconds 5
    }
    throw "Telechargement impossible : $url"
  }
  Invoke-WebRequest $url -OutFile $fichier -UseBasicParsing
}

function Etape($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Ok($t) { Write-Host "    $t" -ForegroundColor Green }

try {
  if ($Kit -eq $Projet -or $Kit.StartsWith("$Projet\src", [StringComparison]::OrdinalIgnoreCase)) { throw 'Choisissez un dossier de kit distinct du projet.' }
  New-Item -ItemType Directory -Force -Path $Cache | Out-Null

  # 1. Compilation du logiciel (serveur + pages)
  if (-not $SansCompilation) {
    Etape 'Compilation du logiciel'
    Push-Location $Projet
    npm run build
    $code = $LASTEXITCODE
    Pop-Location
    if ($code -ne 0) { throw 'La compilation a echoue.' }
  }
  foreach ($f in @('backend\dist\server.js', 'backend\public\index.html', 'backend\package.json')) {
    if (-not (Test-Path (Join-Path $Projet $f))) { throw "Fichier manquant apres compilation : $f" }
  }

  # Partie 21.2 · Un fichier deja telecharge et verifie est reutilise SANS interroger Internet :
  # son empreinte est memorisee dans un fichier .sha256 a cote (cache durable, connexion lente).
  function Depuis-Cache([string]$motif) {
    foreach ($f in Get-ChildItem $Cache -Filter $motif -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending) {
      $sha = "$($f.FullName).sha256"
      if ((Test-Path $sha) -and (Get-FileHash $f.FullName -Algorithm SHA256).Hash -eq (Get-Content $sha -Raw).Trim()) { return $f.FullName }
    }
    return $null
  }
  function Obtenir([string]$url, [string]$fichier, [string]$hash) {
    $hash = $hash.ToUpper()
    # Fichier complet mais different (nouvelle version publiee) : on le supprime au lieu d'y ajouter des octets
    if ((Test-Path $fichier) -and -not (Test-Path "$fichier.partiel")) {
      if ((Get-FileHash $fichier -Algorithm SHA256).Hash -eq $hash) { Set-Content "$fichier.sha256" $hash; return }
      Remove-Item $fichier -Force
    }
    New-Item -ItemType File -Force "$fichier.partiel" | Out-Null      # marque : telechargement en cours, reprise possible
    Telecharger $url $fichier
    Remove-Item "$fichier.partiel" -Force
    if ((Get-FileHash $fichier -Algorithm SHA256).Hash -ne $hash) {
      Remove-Item $fichier -Force
      throw "Fichier telecharge corrompu : $(Split-Path $fichier -Leaf). Relancez le script."
    }
    Set-Content "$fichier.sha256" $hash
  }

  # 2. Node.js portable (version 22), empreinte SHA-256 verifiee
  Etape 'Node.js portable (version 22, Windows 64 bits)'
  $fichierNode = Depuis-Cache 'node-v22*-win-x64.zip'
  if (-not $fichierNode) {
    $base = 'https://nodejs.org/dist/latest-v22.x'
    $sommes = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content -split "`n"
    $ligne = $sommes | Where-Object { $_ -match 'node-v[\d.]+-win-x64\.zip$' } | Select-Object -First 1
    if (-not $ligne) { throw 'Version de Node.js introuvable sur nodejs.org.' }
    $hashNode, $zipNode = ($ligne.Trim() -split '\s+')
    $fichierNode = Join-Path $Cache $zipNode
    Obtenir "$base/$zipNode" $fichierNode $hashNode
  }
  Ok "$(Split-Path $fichierNode -Leaf) (verifie)"

  # 3. Java portable (Eclipse Temurin JRE 17, pour l'import de DAO), empreinte verifiee
  Etape 'Java portable (Temurin JRE 17, Windows 64 bits)'
  $fichierJava = Depuis-Cache 'OpenJDK17U-jre_x64_windows_*.zip'
  if (-not $fichierJava) {
    $infos = Invoke-RestMethod 'https://api.adoptium.net/v3/assets/latest/17/hotspot?os=windows&architecture=x64&image_type=jre&vendor=eclipse'
    $paquet = ($infos | Where-Object { $_.binary.package.name -like '*.zip' } | Select-Object -First 1).binary.package
    if (-not $paquet) { throw 'Java introuvable sur adoptium.net.' }
    $fichierJava = Join-Path $Cache $paquet.name
    Obtenir $paquet.link $fichierJava $paquet.checksum
  }
  Ok "$(Split-Path $fichierJava -Leaf) (verifie)"

  # 4. Assemblage du kit (les donnees d'un kit existant sont conservees)
  Etape "Assemblage du kit dans $Kit"
  foreach ($d in @('runtime', 'app')) { $p = Join-Path $Kit $d; if (Test-Path $p) { Remove-Item -Recurse -Force $p } }
  $temp = Join-Path $Cache 'extraction'
  if (Test-Path $temp) { Remove-Item -Recurse -Force $temp }

  New-Item -ItemType Directory -Force -Path "$Kit\runtime\node", "$Kit\app\backend", "$Kit\data", "$Kit\scripts" | Out-Null
  Expand-Archive $fichierNode -DestinationPath "$temp\node"
  Copy-Item (Get-ChildItem "$temp\node\*\node.exe").FullName "$Kit\runtime\node\node.exe"
  Expand-Archive $fichierJava -DestinationPath "$temp\java"
  Move-Item (Get-ChildItem "$temp\java" -Directory | Select-Object -First 1).FullName "$Kit\runtime\java"
  Remove-Item -Recurse -Force $temp

  Copy-Item -Recurse "$Projet\backend\dist" "$Kit\app\backend\dist"
  Copy-Item -Recurse "$Projet\backend\public" "$Kit\app\backend\public"
  Copy-Item "$Projet\backend\package.json" "$Kit\app\backend\package.json"
  Copy-Item "$PSScriptRoot\portable\GESTION_MP.bat" "$Kit\GESTION_MP.bat" -Force
  Copy-Item "$PSScriptRoot\portable\gestion-mp.ps1" "$Kit\scripts\gestion-mp.ps1" -Force
  # Partie 3.1 · Module OCR facultatif (choix 3 du menu) : installateur et scan d'essai pour télécharger les modèles
  Copy-Item "$PSScriptRoot\installer-ocr.ps1" "$Kit\scripts\installer-ocr.ps1" -Force
  New-Item -ItemType Directory -Force -Path "$Kit\scripts\ocr" | Out-Null
  Copy-Item "$PSScriptRoot\ocr\echantillon-scan.pdf" "$Kit\scripts\ocr\echantillon-scan.pdf" -Force

  # 5. Dependances de production seulement (aucune n'est compilee pour une machine precise)
  Etape 'Installation des dependances de production'
  Push-Location "$Kit\app\backend"
  npm install --omit=dev --no-audit --no-fund --ignore-scripts
  $code = $LASTEXITCODE
  Pop-Location
  if ($code -ne 0) { throw 'Installation des dependances echouee.' }

  # 6. Controle : le kit ne doit jamais contenir la cle privee de licence
  if (Get-ChildItem -Recurse -Force $Kit -Filter 'cle-privee*' -ErrorAction SilentlyContinue) { throw 'Cle privee detectee dans le kit : preparation annulee.' }

  $taille = [math]::Round(((Get-ChildItem -Recurse -Force $Kit | Measure-Object Length -Sum).Sum / 1MB))
  Write-Host "`nKit portable pret : $Kit ($taille Mo)" -ForegroundColor Green
  Write-Host 'Chez le client : copiez le dossier, double-cliquez sur GESTION_MP.bat, choix 4 pour l''installer sur le PC.'
} catch {
  Write-Host "`nERREUR : $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
