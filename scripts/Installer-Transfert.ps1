param(
  [Parameter(Mandatory = $true, Position = 0)]
  [string]$Archive,
  [string]$Destination = (Join-Path $HOME 'Documents\NEXUS')
)

$ErrorActionPreference = 'Stop'
$Archive = (Resolve-Path -LiteralPath $Archive).Path
$Destination = [IO.Path]::GetFullPath($Destination)
if (Test-Path -LiteralPath $Destination) {
  throw "Le dossier existe déjà : $Destination`nChoisis un autre emplacement pour éviter d’écraser des fichiers."
}

$Staging = Join-Path ([IO.Path]::GetTempPath()) ("nexus-restore-" + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $Staging
try {
  Expand-Archive -LiteralPath $Archive -DestinationPath $Staging
  $ProjectSource = Join-Path $Staging 'projet'
  $DataSource = Join-Path $Staging 'donnees\nexus.db'
  if (-not (Test-Path -LiteralPath (Join-Path $ProjectSource 'package.json')) -or -not (Test-Path -LiteralPath $DataSource)) {
    throw 'Cette archive ne contient pas le projet et les données NEXUS attendus.'
  }

  $null = New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Destination)
  Move-Item -LiteralPath $ProjectSource -Destination $Destination
  $appData = Join-Path $env:APPDATA 'NEXUS'
  $null = New-Item -ItemType Directory -Force -Path $appData
  Copy-Item -LiteralPath $DataSource -Destination (Join-Path $appData 'nexus.db') -Force
  $walSource = Join-Path $Staging 'donnees\nexus.db-wal'
  if (Test-Path -LiteralPath $walSource) {
    Copy-Item -LiteralPath $walSource -Destination (Join-Path $appData 'nexus.db-wal') -Force
  }

  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($winget) {
    & winget install --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { throw 'Installation de Node.js échouée. Installe Node.js LTS et relance ce script.' }
    & winget install --id Git.Git --exact --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { Write-Warning 'Git n’a pas été installé automatiquement. Le projet reste utilisable, mais ses fonctions de versionnement nécessiteront Git.' }
    & winget install --id EclipseFoundation.Mosquitto --exact --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) { Write-Warning 'Mosquitto n’a pas été installé automatiquement. NEXUS fonctionnera, mais le broker local MQTT sera indisponible.' }
  } else {
    Write-Warning 'winget est absent. Installe Node.js LTS et Mosquitto, puis relance les commandes ci-dessous.'
  }

  $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $npm) { throw "Node.js est installé, mais npm n’est pas encore dans PATH. Redémarre PowerShell puis exécute : cd `"$Destination`"; npm ci; npm run build" }
  Push-Location $Destination
  try {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'Installation des dépendances npm échouée.' }
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'La compilation a échoué. Les données et le code restent installés.' }
  } finally { Pop-Location }

  Write-Host "NEXUS est prêt dans : $Destination" -ForegroundColor Green
  Write-Host 'Pour reprendre : ouvre ce dossier dans Codex, puis double-clique sur Lancer-NEXUS.cmd.'
  Write-Host 'Si MQTT était configuré : reconnecte-toi dans Diagnostics avec ton mot de passe MQTT.'
  $resume = Join-Path $Staging 'REPRENDRE.txt'
  if (Test-Path -LiteralPath $resume) { Copy-Item -LiteralPath $resume -Destination $Destination }
} finally {
  Remove-Item -LiteralPath $Staging -Recurse -Force -ErrorAction SilentlyContinue
}
