# Partie 21.2 du manuel : dossier Livraison_GestionMP (GestionMP.exe + Java portable pour l'import des DAO)
# Java est repris du cache du kit portable (.cache-kit), jamais telecharge ici.
$ErrorActionPreference = 'Stop'
$Projet = Split-Path -Parent $PSScriptRoot
$Livraison = Join-Path $Projet 'Livraison_GestionMP'
New-Item -ItemType Directory -Force -Path $Livraison | Out-Null
Copy-Item (Join-Path $Projet 'GestionMP.exe') (Join-Path $Livraison 'GestionMP.exe') -Force
Write-Host '    GestionMP.exe copie.'

# Priorite 3 · Module OCR a cote de l'executable : Installer_OCR.bat lance scripts\installer-ocr.ps1
# (serveur local 127.0.0.1:5002, relance a chaque ouverture de session). L'exe l'utilise automatiquement.
New-Item -ItemType Directory -Force -Path (Join-Path $Livraison 'scripts\ocr') | Out-Null
Copy-Item (Join-Path $PSScriptRoot 'installer-ocr.ps1') (Join-Path $Livraison 'scripts\installer-ocr.ps1') -Force
Copy-Item (Join-Path $PSScriptRoot 'ocr\echantillon-scan.pdf') (Join-Path $Livraison 'scripts\ocr') -Force -ErrorAction SilentlyContinue
$bat = @(
  '@echo off',
  'rem Priorite 3 : installation du module OCR (DAO scannes et images des DAO), une seule fois',
  'title GESTION_MP - Installation OCR',
  'cd /d "%~dp0"',
  'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\installer-ocr.ps1" -DemarrageAuto',
  'echo.',
  'echo Termine. Appuyez sur une touche.',
  'pause >nul'
)
Set-Content -Path (Join-Path $Livraison 'Installer_OCR.bat') -Value $bat -Encoding ASCII
Write-Host '    Installer_OCR.bat ajoute (module OCR facultatif).'

if (Test-Path (Join-Path $Livraison 'runtime\java\bin\java.exe')) { Write-Host '    Java portable deja present.'; exit 0 }
# Seule une archive vérifiée (empreinte .sha256 à côté, écrite par Preparer_Kit_Portable.ps1) est utilisée :
# un téléchargement interrompu ne doit jamais être décompressé.
$zip = Get-ChildItem (Join-Path $Projet '.cache-kit') -Filter 'OpenJDK17U-jre_x64_windows_*.zip' -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending |
  Where-Object { (Test-Path "$($_.FullName).sha256") -and (Get-FileHash $_.FullName -Algorithm SHA256).Hash -eq (Get-Content "$($_.FullName).sha256" -Raw).Trim() } |
  Select-Object -First 1
if (-not $zip) {
  Write-Host '    Java portable absent du cache : lancez une fois scripts\Preparer_Kit_Portable.ps1,' -ForegroundColor Yellow
  Write-Host '    ou installez Java 11+ chez le client. Sans Java, l''import des DAO est indisponible.' -ForegroundColor Yellow
  exit 0
}
$temp = Join-Path $env:TEMP 'gmp-jre'
Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
Expand-Archive $zip.FullName $temp
New-Item -ItemType Directory -Force -Path (Join-Path $Livraison 'runtime') | Out-Null
Move-Item (Get-ChildItem $temp -Directory | Select-Object -First 1).FullName (Join-Path $Livraison 'runtime\java')
Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
Write-Host "    Java portable ajoute ($($zip.Name)) : import des DAO disponible."
