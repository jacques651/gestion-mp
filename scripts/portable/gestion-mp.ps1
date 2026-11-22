# Partie 21.2 du manuel : GESTION_MP en mode PORTABLE (sans Docker), lance par GESTION_MP.bat
# Node.js et Java sont dans runtime\, le logiciel dans app\, la base dans data\.
param([ValidateSet('', '1', '2', '3', '4', '5', '6')][string]$Choix = '')
$ErrorActionPreference = 'Continue'
$Racine = Split-Path -Parent $PSScriptRoot
$Node = Join-Path $Racine 'runtime\node\node.exe'
$Donnees = Join-Path $Racine 'data'
# Partie 21.2 · Port : 8080 par defaut ; s'il est pris par un autre programme, le premier libre de 8081 a 8099.
# Le port retenu est memorise dans data\port.txt (le meme est repris aux demarrages suivants).
$FichierPort = Join-Path $Donnees 'port.txt'
$Port = 8080
if (Test-Path $FichierPort) { $Port = [int](Get-Content $FichierPort -Raw).Trim() }
$Url = "http://localhost:$Port"
$Journaux = Join-Path $Racine 'journaux'
$FichierPid = Join-Path $Donnees 'serveur.pid'
$Installation = 'C:\GESTION_MP'
$Host.UI.RawUI.WindowTitle = 'GESTION_MP'

function Etape($t) { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Pause-Fin { Write-Host "`nAppuyez sur Entree pour fermer..."; [void](Read-Host) }
function Echec($t) { Write-Host "`nERREUR : $t" -ForegroundColor Red; Pause-Fin; exit 1 }
function Serveur-Repond {
  try { return (Invoke-WebRequest "$Url/api/health" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { return $false }
}
function Processus-Serveur {
  if (-not (Test-Path $FichierPid)) { return $null }
  $id = [int](Get-Content $FichierPid -Raw)
  $p = Get-Process -Id $id -ErrorAction SilentlyContinue
  # Partie 21.2 · Seul un node.exe lance depuis CE dossier compte (un fichier .pid copie d'ailleurs est ignore)
  $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId = $id" -ErrorAction SilentlyContinue).CommandLine
  if ($p -and $p.ProcessName -eq 'node' -and $cmd -and $cmd.IndexOf($Racine, [StringComparison]::OrdinalIgnoreCase) -ge 0) { return $p }
  Remove-Item $FichierPid -ErrorAction SilentlyContinue
  return $null
}
# Lance depuis une cle USB ou un lecteur reseau : on conseille l'installation sur le disque du PC
$SurCle = ([System.IO.DriveInfo]::new($Racine.Substring(0, 1))).DriveType -ne 'Fixed'

# ---------------------------------------------------------------------------------------------
# Menu : sans touche pendant 5 secondes, on demarre
# ---------------------------------------------------------------------------------------------
function Lire-Choix {
  Clear-Host
  Write-Host '=============================================' -ForegroundColor DarkGreen
  Write-Host '        GESTION_MP  (version portable)' -ForegroundColor Green
  Write-Host '=============================================' -ForegroundColor DarkGreen
  Write-Host '  1. Demarrer le logiciel            (par defaut)'
  Write-Host '  2. Arreter le logiciel'
  Write-Host '  3. Installer l''OCR (DAO scannes : Python 3.11+, environ 3 Go, une seule fois)'
  Write-Host "  4. Installer sur ce PC ($Installation, raccourci sur le Bureau)"
  Write-Host '  5. Sauvegarder les donnees'
  Write-Host '  6. Afficher le journal (diagnostic)'
  if ($SurCle) { Write-Host "`n  Conseil : vous etes sur une cle USB. Choisissez 4 pour installer sur ce PC." -ForegroundColor Yellow }
  Write-Host ''
  Write-Host 'Votre choix (1 a 6). Demarrage automatique dans 5 s : ' -NoNewline
  $fin = (Get-Date).AddSeconds(5)
  while ((Get-Date) -lt $fin) {
    if ([Console]::KeyAvailable) {
      $c = [Console]::ReadKey($true).KeyChar
      if ('123456'.Contains([string]$c)) { Write-Host $c; return [string]$c }
      if ($c -eq [char]13) { Write-Host '1'; return '1' }
    }
    Start-Sleep -Milliseconds 100
  }
  Write-Host '1'; return '1'
}

# ---------------------------------------------------------------------------------------------
# Demarrage : Node.js portable en arriere-plan, Java portable dans le PATH, base dans data\
# ---------------------------------------------------------------------------------------------
# Partie 3.1 · Module OCR (installe par le choix 3) : serveur Python local sur le port 5002
$InstallateurOcr = Join-Path $PSScriptRoot 'installer-ocr.ps1'
$ServeurOcr = Join-Path $env:LOCALAPPDATA 'GESTION_MP\ocr\venv\Scripts\opendataloader-pdf-hybrid.exe'
function Ocr-Repond { try { return (Invoke-WebRequest 'http://127.0.0.1:5002/health' -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { return $false } }

function Installer-Ocr {
  Etape 'Installation du module OCR (DAO scannes)'
  if (-not (Test-Path $InstallateurOcr)) { Echec 'scripts\installer-ocr.ps1 absent du kit : preparez un kit recent.' }
  Write-Host '    Python 3.11+, PyTorch (CPU), OpenDataLoader puis modeles OCR : environ 3 Go a telecharger, une seule fois.'
  Write-Host '    Le serveur OCR sera relance automatiquement a chaque ouverture de session Windows.'
  # -DemarrageAuto : tache planifiee « GESTION_MP OCR » a l'ouverture de session
  & powershell -NoProfile -ExecutionPolicy Bypass -File $InstallateurOcr -DemarrageAuto
  if ($LASTEXITCODE -ne 0) { Echec 'Installation de l''OCR interrompue. Relancez le choix 3 : les telechargements deja faits sont conserves.' }
  Write-Host "`n    OCR installe : les DAO scannes sont maintenant lus automatiquement." -ForegroundColor Green
  Pause-Fin
}

function Demarrer {
  Etape 'Demarrage de GESTION_MP'
  # OCR installe mais arrete (par exemple apres un redemarrage sans ouverture de session) : relance en arriere-plan
  if ((Test-Path $ServeurOcr) -and (Test-Path $InstallateurOcr) -and -not (Ocr-Repond)) {
    Start-Process powershell -WindowStyle Hidden -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$InstallateurOcr`"", '-DemarrerSeulement')
    Write-Host '    Module OCR : relance en arriere-plan.'
  }
  if (-not (Test-Path $Node)) { Echec 'runtime\node\node.exe introuvable : kit incomplet. Recopiez le dossier complet.' }
  if (Serveur-Repond) { Write-Host '    Le logiciel tourne deja.' -ForegroundColor Green }
  else {
    # Notre propre serveur encore en train de demarrer (lancement precedent) : on l'attend au lieu d'en lancer un second
    $ancien = Processus-Serveur
    if ($ancien) { Write-Host '    Un demarrage precedent est en cours, attente...'; $p = $ancien }
    else {
    New-Item -ItemType Directory -Force -Path $Donnees, $Journaux | Out-Null
    # Port occupe par un autre programme : on prend le premier port libre
    $libre = { param($n) try { $l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $n); $l.Start(); $l.Stop(); $true } catch { $false } }
    if (-not (& $libre $Port)) {
      $nouveau = 8081..8099 | Where-Object { & $libre $_ } | Select-Object -First 1
      if (-not $nouveau) { Echec 'Aucun port libre entre 8080 et 8099.' }
      Write-Host "    Le port $Port est utilise par un autre programme : GESTION_MP utilisera le port $nouveau." -ForegroundColor Yellow
      $script:Port = $nouveau; $script:Url = "http://localhost:$nouveau"
    }
    Set-Content -Path $FichierPort -Value $Port
    $env:NODE_ENV = 'production'
    $env:PORT = "$Port"
    $env:HOST = '127.0.0.1'            # accessible depuis ce PC seulement
    $env:DATA_DIR = $Donnees
    $env:JAVA_HOME = Join-Path $Racine 'runtime\java'
    $env:PATH = "$env:JAVA_HOME\bin;$(Split-Path $Node);$env:PATH"
    $p = Start-Process -FilePath $Node -ArgumentList "`"$Racine\app\backend\dist\server.js`"" -WorkingDirectory $Racine `
      -WindowStyle Hidden -PassThru -RedirectStandardOutput "$Journaux\serveur.log" -RedirectStandardError "$Journaux\erreurs.log"
    Set-Content -Path $FichierPid -Value $p.Id
    }
    Write-Host '    Attente du serveur' -NoNewline
    $fin = (Get-Date).AddSeconds(60)
    while (-not (Serveur-Repond)) {
      if ($p.HasExited -or (Get-Date) -gt $fin) {
        Write-Host ''
        # Le serveur ecrit ses erreurs (format JSON) dans serveur.log ; Node ecrit ses plantages dans erreurs.log
        Get-Content "$Journaux\serveur.log" -Tail 8 -ErrorAction SilentlyContinue | Write-Host -ForegroundColor DarkYellow
        Get-Content "$Journaux\erreurs.log" -Tail 15 -ErrorAction SilentlyContinue | Write-Host -ForegroundColor DarkYellow
        Echec 'Le logiciel n''a pas demarre. Les dernieres lignes du journal sont ci-dessus.'
      }
      Write-Host '.' -NoNewline; Start-Sleep -Seconds 1
    }
    Write-Host ''
  }
  Write-Host "`nGESTION_MP est disponible : $Url" -ForegroundColor Green
  Start-Process $Url
  Write-Host 'Cette fenetre se ferme dans 5 secondes. Le logiciel continue de tourner en arriere-plan.'
  Start-Sleep -Seconds 5
}

# ---------------------------------------------------------------------------------------------
# Arret propre : la base est fermee correctement (jeton local ecrit par le serveur)
# ---------------------------------------------------------------------------------------------
function Arreter {
  Etape 'Arret de GESTION_MP'
  $p = Processus-Serveur
  $jeton = Join-Path $Donnees 'arret.jeton'
  if (Test-Path $jeton) {
    try { Invoke-RestMethod "$Url/api/health/arret" -Method Post -Headers @{ 'x-jeton-arret' = (Get-Content $jeton -Raw).Trim() } -TimeoutSec 5 | Out-Null } catch { }
  }
  if ($p) {
    if (-not $p.WaitForExit(15000)) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; Write-Host '    Arret force.' -ForegroundColor Yellow }
  }
  Remove-Item $FichierPid -ErrorAction SilentlyContinue
  Write-Host '    Logiciel arrete. Les donnees sont conservees.' -ForegroundColor Green
}

# ---------------------------------------------------------------------------------------------
# Sauvegarde : logiciel arrete, copie complete de data\ dans sauvegardes\, puis redemarrage
# ---------------------------------------------------------------------------------------------
function Sauvegarder {
  $tournait = Serveur-Repond
  if ($tournait) { Arreter }
  Etape 'Sauvegarde des donnees'
  $dossier = Join-Path $Racine 'sauvegardes'
  New-Item -ItemType Directory -Force -Path $dossier | Out-Null
  $zip = Join-Path $dossier ("data_" + (Get-Date -Format 'yyyy-MM-dd_HH-mm') + '.zip')
  Compress-Archive -Path "$Donnees\*" -DestinationPath $zip -Force
  Write-Host "    Sauvegarde : $zip" -ForegroundColor Green
  Write-Host '    Copiez aussi ce fichier sur une cle USB ou un autre disque.'
  if ($tournait) { Demarrer } else { Pause-Fin }
}

# ---------------------------------------------------------------------------------------------
# Installation sur le disque du PC + raccourcis Bureau et demarrage de Windows
# ---------------------------------------------------------------------------------------------
function Installer {
  Etape "Installation dans $Installation"
  if ($Racine -ieq $Installation) { Write-Host '    Deja installe ici.'; Pause-Fin; return }
  if (Test-Path "$Installation\data\marches-publics.db") {
    Echec "Une installation avec des donnees existe deja dans $Installation. Pour une mise a jour, copiez seulement les dossiers app, runtime et scripts."
  }
  # Partie 21.2 · La base ne doit jamais etre copiee pendant que le serveur l'utilise
  if ((Serveur-Repond) -or (Processus-Serveur)) { Arreter }
  New-Item -ItemType Directory -Force -Path $Installation | Out-Null
  foreach ($d in @('runtime', 'app', 'scripts', 'data')) {
    Write-Host "    Copie de $d..."
    Copy-Item -Recurse -Force (Join-Path $Racine $d) $Installation
  }
  # Fichiers propres a l'execution en cours sur la cle : sans objet sur le PC
  foreach ($f in @('serveur.pid', 'serveur.lock', 'arret.jeton', 'port.txt')) { Remove-Item "$Installation\data\$f" -ErrorAction SilentlyContinue }
  Copy-Item -Force (Join-Path $Racine 'GESTION_MP.bat') $Installation
  $shell = New-Object -ComObject WScript.Shell
  foreach ($lnk in @("$([Environment]::GetFolderPath('Desktop'))\GESTION_MP.lnk", "$([Environment]::GetFolderPath('Startup'))\GESTION_MP.lnk")) {
    $r = $shell.CreateShortcut($lnk)
    $r.TargetPath = "$Installation\GESTION_MP.bat"
    $r.WorkingDirectory = $Installation
    if ($lnk -like '*Startup*') { $r.Arguments = '1'; $r.WindowStyle = 7 }
    $r.Save()
  }
  Write-Host "    Installe. Raccourci « GESTION_MP » sur le Bureau ; demarrage automatique avec Windows." -ForegroundColor Green
  Write-Host '    Vous pouvez retirer la cle USB.'
  & "$Installation\GESTION_MP.bat" 1
}

# ---------------------------------------------------------------------------------------------
if (-not $Choix) { $Choix = Lire-Choix }
switch ($Choix) {
  '1' { Demarrer }
  '2' { Arreter; Start-Sleep -Seconds 3 }
  '3' { Installer-Ocr }
  '4' { Installer }
  '5' { Sauvegarder }
  '6' {
    Etape 'Journal (50 dernieres lignes)'
    Get-Content (Join-Path $Journaux 'serveur.log') -Tail 30 -ErrorAction SilentlyContinue
    Get-Content (Join-Path $Journaux 'erreurs.log') -Tail 20 -ErrorAction SilentlyContinue | Write-Host -ForegroundColor DarkYellow
    Pause-Fin
  }
}
