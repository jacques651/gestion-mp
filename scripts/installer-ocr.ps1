# Partie 3.1 du manuel (conformité) · Installation du module OCR (DAO scannés) sur un poste Windows
# Installe le serveur hybride OpenDataLoader PDF (docling + EasyOCR), télécharge les modèles une fois,
# puis le lance en arrière-plan sur 127.0.0.1:5002 (port local, jamais exposé au réseau).
#
# Utilisation (PowerShell, dans le dossier GESTION_MP) :
#   powershell -ExecutionPolicy Bypass -File scripts\installer-ocr.ps1
#   ... -DemarrageAuto   : relance aussi le serveur OCR à chaque ouverture de session Windows
#   ... -DemarrerSeulement : ne réinstalle rien, relance seulement le serveur
# Nécessite : Python 3.11 ou plus récent (exigence d'opendataloader-pdf[hybrid]), environ 3 Go d'espace disque,
# une connexion Internet pour l'installation uniquement.
param(
  [int]$Port = 5002,
  [switch]$DemarrageAuto,
  [switch]$DemarrerSeulement
)
$ErrorActionPreference = 'Stop'
$VersionOdl = '2.5.22'                       # même version que le paquet Node @opendataloader/pdf
$Racine = Join-Path $env:LOCALAPPDATA 'GESTION_MP\ocr'
$Venv = Join-Path $Racine 'venv'
$Serveur = Join-Path $Venv 'Scripts\opendataloader-pdf-hybrid.exe'
$Journal = Join-Path $Racine 'ocr.log'
$Echantillon = Join-Path $PSScriptRoot 'ocr\echantillon-scan.pdf'
$Url = "http://127.0.0.1:$Port"

function Etape($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Ok($t) { Write-Host "    $t" -ForegroundColor Green }
function Echec($t) { Write-Host "    $t" -ForegroundColor Red; exit 1 }

function Test-Ocr {
  try { (Invoke-WebRequest -UseBasicParsing -Uri "$Url/health" -TimeoutSec 2).StatusCode -eq 200 } catch { $false }
}

function Lancer-Serveur {
  if (Test-Ocr) { Ok "Serveur OCR déjà actif sur $Url"; return }
  # Options OCR fixées au lancement : OCR forcé, français puis anglais
  $arguments = @('--host', '127.0.0.1', '--port', "$Port", '--force-ocr', '--ocr-lang', 'fr,en', '--log-level', 'warning')
  $p = Start-Process -FilePath $Serveur -ArgumentList $arguments -WindowStyle Hidden -PassThru `
    -RedirectStandardError $Journal -RedirectStandardOutput "$Journal.out"
  # Partie 3.1 · Au 1er lancement, le serveur télécharge ses modèles (environ 1 Go) AVANT de répondre :
  # sur une connexion lente, cela peut durer plus d'une heure. Attente maximale : 4 heures.
  Write-Host '    Démarrage du serveur OCR (au 1er lancement : téléchargement des modèles, parfois plus d''une heure)'
  $debut = Get-Date
  while (-not (Test-Ocr)) {
    if ($p.HasExited) { Echec "Le serveur OCR s'est arrêté (téléchargement interrompu ?). Relancez l'installation. Journal : $Journal" }
    if (((Get-Date) - $debut).TotalHours -gt 4) { Echec "Le serveur OCR ne répond toujours pas après 4 heures. Consultez $Journal" }
    Start-Sleep -Seconds 15
    Write-Host ("    ... {0:N0} min" -f ((Get-Date) - $debut).TotalMinutes)
  }
  Ok "Serveur OCR actif sur $Url (journal : $Journal)"
}

if (-not $DemarrerSeulement) {
  # 1. Python 3.11+ (lanceur « py » de Windows en priorité)
  Etape 'Vérification de Python (3.11 ou plus récent)'
  $Python = $null
  # Chaque candidat : exécutable puis options (« py -3.12 »). Le « , » garde « python » sous forme de tableau.
  foreach ($c in @(@('py', '-3.12'), @('py', '-3.11'), @('py', '-3'), ,@('python'))) {
    try {
      $opts = @($c | Select-Object -Skip 1)
      $v = & $c[0] @opts -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
      if ($LASTEXITCODE -eq 0 -and $v -and ([version]$v -ge [version]'3.11')) { $Python = $c; Ok "Python $v trouvé ($($c -join ' '))"; break }
    } catch { }
  }
  if (-not $Python) { Echec 'Python 3.11+ introuvable. Installez-le depuis https://www.python.org/downloads/ (cochez « Add python.exe to PATH »), puis relancez ce script.' }

  # 2. Environnement Python isolé, propre à GESTION_MP
  Etape "Environnement Python dans $Venv"
  New-Item -ItemType Directory -Force -Path $Racine | Out-Null
  if (-not (Test-Path (Join-Path $Venv 'Scripts\python.exe'))) {
    $opts = @($Python | Select-Object -Skip 1)
    & $Python[0] @opts -m venv $Venv
    if ($LASTEXITCODE -ne 0) { Echec 'Création de l''environnement Python impossible.' }
  }
  $Pip = Join-Path $Venv 'Scripts\python.exe'
  & $Pip -m pip install --upgrade pip --quiet
  if ($LASTEXITCODE -ne 0) { Echec 'Mise à jour de pip impossible (connexion Internet ?).' }
  Ok 'Environnement prêt'

  # 3. PyTorch version CPU (évite plusieurs Go de bibliothèques CUDA), puis opendataloader-pdf[hybrid]
  Etape 'Installation de PyTorch (CPU) et opendataloader-pdf[hybrid] (plusieurs minutes)'
  # Connexion lente : délai de 300 s par fichier et 20 nouvelles tentatives
  & $Pip -m pip install --timeout 300 --retries 20 torch torchvision --extra-index-url https://download.pytorch.org/whl/cpu
  if ($LASTEXITCODE -ne 0) { Echec 'Installation de PyTorch échouée.' }
  & $Pip -m pip install --timeout 300 --retries 20 "opendataloader-pdf[hybrid]==$VersionOdl"
  if ($LASTEXITCODE -ne 0) { Echec 'Installation de opendataloader-pdf[hybrid] échouée.' }
  Ok 'Paquets installés'
}

if (-not (Test-Path $Serveur)) { Echec "Serveur OCR non installé ($Serveur). Relancez sans -DemarrerSeulement." }

# 4. Lancement en arrière-plan
Etape "Lancement du serveur OCR sur le port $Port"
Lancer-Serveur

if (-not $DemarrerSeulement) {
  # 5. Modèles : une conversion d'essai télécharge la mise en page, la détection de tableaux et EasyOCR (français)
  Etape 'Téléchargement des modèles OCR (une seule fois, environ 1 Go)'
  if (Test-Path $Echantillon) {
    & curl.exe -sf -F "files=@$Echantillon" "$Url/v1/convert/file" -o NUL --max-time 14400
    if ($LASTEXITCODE -ne 0) { Echec "Téléchargement des modèles échoué. Consultez $Journal" }
    Ok 'Modèles téléchargés : l''OCR fonctionne désormais hors-ligne'
  } else {
    Write-Host "    Échantillon absent ($Echantillon) : les modèles seront téléchargés au premier scan importé." -ForegroundColor Yellow
  }
}

# 6. Relance automatique à l'ouverture de session (facultatif)
if ($DemarrageAuto) {
  Etape 'Démarrage automatique à l''ouverture de session'
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -DemarrerSeulement -Port $Port"
  $declencheur = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
  Register-ScheduledTask -TaskName 'GESTION_MP OCR' -Action $action -Trigger $declencheur -Force | Out-Null
  Ok 'Tâche planifiée « GESTION_MP OCR » créée'
}

Write-Host "`nModule OCR prêt. GESTION_MP l'utilisera automatiquement pour les DAO scannés ($Url)." -ForegroundColor Green
