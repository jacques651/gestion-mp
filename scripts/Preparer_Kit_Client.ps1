# Partie 21.2 du manuel : exporter une image deja construite et livrer uniquement les fichiers client.
[CmdletBinding()]
param(
  [string]$Destination = 'H:\Kit_Client_GESTION_MP',
  [string]$SourceDonnees = ''
)
$ErrorActionPreference = 'Stop'
try {
  $projet = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker Desktop est requis pour exporter l''image.' }
  & docker info --format '{{.OSType}}'
  if ($LASTEXITCODE -ne 0) { throw 'Demarrez Docker Desktop.' }
  $plateforme = & docker image inspect gestion-mp:latest --format '{{.Os}}/{{.Architecture}}'
  if ($LASTEXITCODE -ne 0 -or $plateforme -ne 'linux/amd64') { throw 'Construisez d''abord l''image : docker compose build app (Linux x64).' }
  $kit = [System.IO.Path]::GetFullPath($Destination)
  if (-not (Test-Path -LiteralPath ([System.IO.Path]::GetPathRoot($kit)))) { throw 'Le lecteur de destination n''est pas branche.' }
  if ((Test-Path -LiteralPath $kit) -and @(Get-ChildItem -LiteralPath $kit -Force).Count -gt 0) { throw 'Le dossier du kit doit etre vide. Choisissez un nouveau dossier pour cette livraison.' }
  if ($SourceDonnees) {
    $source = (Resolve-Path -LiteralPath $SourceDonnees).Path
    if (Test-Path -LiteralPath (Join-Path $source 'serveur.lock')) { throw 'Utilisez uniquement une sauvegarde a froid de la base client.' }
    if ($kit.StartsWith($source.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase) -or $kit -eq $source) { throw 'Le kit doit etre distinct des donnees sources.' }
  }
  New-Item -ItemType Directory -Force -Path $kit, (Join-Path $kit 'data') | Out-Null
  Copy-Item -LiteralPath (Join-Path $projet 'docker-compose.yml') -Destination $kit
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Lancer_GESTION_MP.ps1') -Destination $kit
  Copy-Item -LiteralPath (Join-Path $projet 'docs/GUIDE_DEPLOIEMENT_CLIENT.md') -Destination $kit
  if ($SourceDonnees) { Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination (Join-Path $kit 'data') -Recurse }
  # Pas de copie implicite des donnees du developpeur, ni de la cle privee du fournisseur.
  $archive = Join-Path $kit 'gestion-mp.tar'
  & docker save -o $archive gestion-mp:latest
  if ($LASTEXITCODE -ne 0) { throw 'Export de l''image impossible. Verifiez la place disponible et le format de la cle USB.' }
  (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash | Set-Content -LiteralPath (Join-Path $kit 'gestion-mp.sha256') -Encoding ASCII
  Write-Host "Kit exporte : $kit" -ForegroundColor Green
  Write-Host 'Testez ce kit sur un poste distinct avant la livraison.'
} catch {
  Write-Host "ERREUR : $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
