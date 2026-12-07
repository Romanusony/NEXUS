param(
  [string]$Destination = (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Transfert-NEXUS.zip')
)

$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Database = Join-Path $env:APPDATA 'NEXUS\nexus.db'

Write-Host 'Ferme NEXUS avant le transfert (y compris depuis la zone de notification).' -ForegroundColor Yellow
if (Get-Process -Name 'NEXUS' -ErrorAction SilentlyContinue) {
  throw 'NEXUS fonctionne encore. Ferme l’application, puis relance ce script.'
}
if (-not (Test-Path -LiteralPath $Database)) {
  throw "Base NEXUS introuvable : $Database"
}

$Destination = [IO.Path]::GetFullPath($Destination)
$null = New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Destination)
$Staging = Join-Path ([IO.Path]::GetTempPath()) ("nexus-transfer-" + [guid]::NewGuid().ToString('N'))
$ProjectCopy = Join-Path $Staging 'projet'
$DataCopy = Join-Path $Staging 'donnees'
$null = New-Item -ItemType Directory -Path $ProjectCopy, $DataCopy

function Copy-ProjectTree([string]$Source, [string]$Target) {
  foreach ($item in Get-ChildItem -LiteralPath $Source -Force) {
    if ($item.PSIsContainer -and $excludedDirectories -contains $item.Name) { continue }
    $targetPath = Join-Path $Target $item.Name
    if ($item.PSIsContainer) {
      $null = New-Item -ItemType Directory -Force -Path $targetPath
      Copy-ProjectTree $item.FullName $targetPath
    } else {
      Copy-Item -LiteralPath $item.FullName -Destination $targetPath -Force
    }
  }
}

try {
  $excludedDirectories = @('node_modules', 'out', 'dist', 'release', '.vite', '.cache', 'coverage', 'backups')
  Copy-ProjectTree $ProjectRoot $ProjectCopy

  Copy-Item -LiteralPath $Database -Destination (Join-Path $DataCopy 'nexus.db')
  $wal = "$Database-wal"
  if (Test-Path -LiteralPath $wal) {
    Copy-Item -LiteralPath $wal -Destination (Join-Path $DataCopy 'nexus.db-wal')
  }
  $branch = (& git -C $ProjectRoot branch --show-current 2>$null)
  $changes = (& git -C $ProjectRoot status --short 2>$null) -join "`r`n"
  @"
Transfert NEXUS créé le $(Get-Date -Format 'yyyy-MM-dd HH:mm')
Branche : $branch

État Git au moment du transfert :
$changes

Les fichiers modifiés et non suivis sont inclus dans le dossier projet.
Les dépendances npm et les compilations seront réinstallées sur l’autre ordinateur.
Les identifiants MQTT chiffrés par Windows ne peuvent pas être transférés : reconnecte MQTT dans Diagnostics sur le nouvel ordinateur.
"@ | Set-Content -LiteralPath (Join-Path $Staging 'REPRENDRE.txt') -Encoding UTF8

  if ([IO.Path]::GetExtension($Destination) -ne '.zip') { throw 'Le fichier de transfert doit avoir l’extension .zip.' }
  if (Test-Path -LiteralPath $Destination) { Remove-Item -LiteralPath $Destination -Force }
  $tar = Get-Command tar.exe -ErrorAction SilentlyContinue
  if (-not $tar) { throw 'tar.exe est introuvable. Windows 10/11 est nécessaire pour créer l’archive de transfert.' }
  & $tar.Source -a -c -f $Destination -C $Staging .
  if ($LASTEXITCODE -ne 0) { throw 'La création du ZIP de transfert a échoué.' }
  Write-Host "Transfert prêt : $Destination" -ForegroundColor Green
  Write-Host 'Copie ce ZIP sur le nouvel ordinateur (clé USB ou espace cloud), puis lance scripts\Installer-Transfert.ps1.'
} finally {
  Remove-Item -LiteralPath $Staging -Recurse -Force -ErrorAction SilentlyContinue
}
