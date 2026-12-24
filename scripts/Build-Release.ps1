$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$candidate = Join-Path (Get-Location) 'release/mise-a-jour/candidat'
if (Test-Path -LiteralPath $candidate) {
  throw 'Un candidat existe déjà. Valide-le ou supprime-le explicitement avant de compiler.'
}
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& npx.cmd --no-install electron-builder --win --publish never
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
@{ version = $version; created = (Get-Date).ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $candidate 'candidat.json') -Encoding UTF8
