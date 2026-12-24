[CmdletBinding(SupportsShouldProcess = $true)]
param([string]$Suffix = '')
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$root = (Get-Location).Path
$stage = Join-Path $root 'release/mise-a-jour'
$candidate = Join-Path $stage 'candidat'
if ($Suffix -and $Suffix -notmatch '^[a-zA-Z0-9][a-zA-Z0-9.-]*$') { throw 'Suffixe invalide.' }
$manifest = Get-Content -LiteralPath (Join-Path $candidate 'candidat.json') -Raw | ConvertFrom-Json
if ($manifest.version -notmatch '^\d+\.\d+\.\d+$') { throw 'Version invalide.' }
$installer = Join-Path $candidate ("nexus-{0}-setup.exe" -f $manifest.version)
if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) { throw 'Installateur absent.' }
$name = "NEXUS-V$($manifest.version)"
if ($Suffix) { $name += "-$Suffix" }
$destination = Join-Path (Join-Path $root 'release') $name
if (Test-Path -LiteralPath $destination) { throw "La version existe déjà : $destination. Choisis un suffixe." }
if ($PSCmdlet.ShouldProcess($destination, 'Enregistrer la version locale validée')) {
  Move-Item -LiteralPath $candidate -Destination $destination
  Write-Output "Version locale enregistrée dans $destination"
  foreach ($generated in @((Join-Path $destination 'win-unpacked'), (Join-Path $stage 'dev'))) {
    if (-not (Test-Path -LiteralPath $generated)) { continue }
    $resolved = (Resolve-Path -LiteralPath $generated).Path
    $expected = [IO.Path]::GetFullPath($generated)
    if ($resolved -ne $expected -or ((Get-Item -LiteralPath $resolved -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
      Write-Warning "Nettoyage ignoré pour $generated"
      continue
    }
    try { Remove-Item -LiteralPath $resolved -Recurse -Force -ErrorAction Stop }
    catch { Write-Warning "Dossier temporaire encore utilisé : $resolved" }
  }
}
