# Syncs this local project into Antigravity's plugins folder and optionally runs kit setup.
# Re-run with -SkipSetup after editing skills, templates, or kit scripts in this project.
#   powershell -ExecutionPolicy Bypass -File install.ps1
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Voice
#   powershell -ExecutionPolicy Bypass -File install.ps1 -SkipSetup
param(
  [switch]$Voice,
  [switch]$SkipSetup,
  [string]$PluginsDir = "$HOME\.gemini\config\plugins"
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path $PSScriptRoot).Path
$DestDir = Join-Path $PluginsDir 'animation-skills'

if (-not (Test-Path $PluginsDir)) {
  New-Item -ItemType Directory -Force -Path $PluginsDir | Out-Null
}

# Replace legacy junction/symlink if present
if (Test-Path $DestDir) {
  $item = Get-Item -Force $DestDir
  if ([bool]($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    cmd /c rmdir "$DestDir"
    if ($LASTEXITCODE -ne 0) { throw "Failed to remove reparse point: $DestDir" }
  }
}

New-Item -ItemType Directory -Force -Path $DestDir | Out-Null

function Sync-Tree {
  param(
    [string]$Source,
    [string]$Target,
    [string[]]$ExcludeDirs = @()
  )
  New-Item -ItemType Directory -Force -Path $Target | Out-Null
  $srcItems = Get-ChildItem -Force -Path $Source
  $srcNames = @{}

  foreach ($item in $srcItems) {
    if ($item.PSIsContainer) {
      if ($item.Name -in $ExcludeDirs) { continue }
      $srcNames[$item.Name] = $true
      Sync-Tree -Source $item.FullName -Target (Join-Path $Target $item.Name) -ExcludeDirs $ExcludeDirs
    } else {
      $srcNames[$item.Name] = $true
      Copy-Item -Force -Path $item.FullName -Destination (Join-Path $Target $item.Name)
    }
  }

  # Remove stale items in Target that were deleted from Source (preserving excluded runtime dirs)
  foreach ($dstItem in (Get-ChildItem -Force -Path $Target)) {
    if ($dstItem.PSIsContainer -and ($dstItem.Name -in $ExcludeDirs)) { continue }
    if (-not $srcNames.ContainsKey($dstItem.Name)) {
      Remove-Item -Recurse -Force -Path $dstItem.FullName
    }
  }
}

foreach ($file in @('plugin.json', 'README.md', 'LICENSE')) {
  $srcFile = Join-Path $Root $file
  if (Test-Path $srcFile) {
    Copy-Item -Force -Path $srcFile -Destination (Join-Path $DestDir $file)
  }
}

foreach ($dir in @('assets', 'docs', 'lore')) {
  $srcDir = Join-Path $Root $dir
  if (Test-Path $srcDir) {
    Sync-Tree -Source $srcDir -Target (Join-Path $DestDir $dir)
  }
}

Sync-Tree -Source (Join-Path $Root 'kit') -Target (Join-Path $DestDir 'kit') -ExcludeDirs @('node_modules', '.venv', 'models', 'vendor', '__pycache__')
Sync-Tree -Source (Join-Path $Root 'skills') -Target (Join-Path $DestDir 'skills') -ExcludeDirs @('.work', 'seg', 'stills', '__pycache__')

Write-Host "Synced plugin: $DestDir <- $Root" -ForegroundColor Green

if (-not $SkipSetup) {
  $setupScript = Join-Path $DestDir 'kit\setup.ps1'
  if ($Voice) {
    & $setupScript -Voice
  } else {
    & $setupScript
  }
}
