# Windows PowerShell equivalent of make.sh:
# Build a stick-figure reel end to end: voice -> word timings -> music + SFX -> picture -> <reel>\<name>.mp4
#   powershell -ExecutionPolicy Bypass -File make.ps1 <reel-folder> [-Voice keep|kokoro|elevenlabs|file] [-Workers 4] [-AudioOnly]
param(
  [Parameter(Mandatory = $true)][string]$ReelDir,
  [string]$Voice = 'keep',
  [int]$Workers = 4,
  [switch]$AudioOnly
)

$ErrorActionPreference = 'Stop'
$ENGINE = $PSScriptRoot
$KIT = (Resolve-Path "$ENGINE\..\..\..\kit").Path
$DIR = (Resolve-Path $ReelDir).Path
$PY = "$KIT\.venv\Scripts\python.exe"
if (-not (Test-Path $PY)) {
  throw "The voice tools aren't set up: run  powershell -ExecutionPolicy Bypass -File `"$KIT\setup.ps1`" -Voice"
}

$voiceFile = $null
if ($Voice -notin @('keep', 'kokoro', 'elevenlabs')) {
  $voiceFile = (Resolve-Path $Voice).Path
}

$env:NODE_PATH = "$KIT\node_modules"
$NAME = Split-Path -Leaf $DIR

Push-Location $DIR
try {
  New-Item -ItemType Directory -Force -Path 'audio' | Out-Null

  Write-Host "== voice: $Voice" -ForegroundColor Cyan
  switch ($Voice) {
    'keep' {
      if (-not (Test-Path 'audio\vo.wav')) {
        if (-not (Test-Path 'audio\vo_kokoro.wav')) {
          & $PY "$ENGINE\tools\tts_kokoro.py"
          if ($LASTEXITCODE -ne 0) { throw "tts_kokoro.py failed ($LASTEXITCODE)" }
        }
        Copy-Item 'audio\vo_kokoro.wav' 'audio\vo.wav' -Force
      }
    }
    'kokoro' {
      & $PY "$ENGINE\tools\tts_kokoro.py"
      if ($LASTEXITCODE -ne 0) { throw "tts_kokoro.py failed ($LASTEXITCODE)" }
      Copy-Item 'audio\vo_kokoro.wav' 'audio\vo.wav' -Force
    }
    'elevenlabs' {
      & $PY "$ENGINE\tools\tts_elevenlabs.py" 'audio\vo_el.mp3'
      if ($LASTEXITCODE -ne 0) { throw "tts_elevenlabs.py failed ($LASTEXITCODE)" }
      ffmpeg -v error -y -i 'audio\vo_el.mp3' -ac 1 -ar 44100 'audio\vo.wav'
      if ($LASTEXITCODE -ne 0) { throw "ffmpeg conversion failed ($LASTEXITCODE)" }
    }
    default {
      ffmpeg -v error -y -i $voiceFile -ac 1 -ar 44100 'audio\vo.wav'
      if ($LASTEXITCODE -ne 0) { throw "ffmpeg conversion failed ($LASTEXITCODE)" }
    }
  }

  # Trim leading/trailing silence so the hook lands on frame 1
  ffmpeg -v error -y -i 'audio\vo.wav' -af 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse' 'audio\vo_trim.wav'
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg silence trim failed ($LASTEXITCODE)" }
  Move-Item -Force 'audio\vo_trim.wav' 'audio\vo.wav'

  Write-Host '== aligning words to the voice' -ForegroundColor Cyan
  & $PY "$ENGINE\tools\align.py" 'audio\vo.wav'
  if ($LASTEXITCODE -ne 0) { throw "align.py failed ($LASTEXITCODE)" }

  Write-Host '== music + sfx mix' -ForegroundColor Cyan
  & $PY 'audio.py'
  if ($LASTEXITCODE -ne 0) { throw "audio.py failed ($LASTEXITCODE)" }

  if (-not $AudioOnly -or -not (Test-Path 'silent.mp4')) {
    Write-Host "== rendering shots with $Workers workers" -ForegroundColor Cyan
    if (Test-Path 'seg') { Remove-Item -Recurse -Force 'seg' }
    New-Item -ItemType Directory -Force -Path 'seg' | Out-Null

    $N = (Select-String -Path 'web\shots.js' -Pattern 'SHOTS\.push' -AllMatches).Matches.Count
    if ($N -le 0) { throw 'No SHOTS.push entries found in web\shots.js' }

    $procs = @()
    for ($w = 0; $w -lt $Workers; $w++) {
      $ids = @()
      for ($i = $w; $i -lt $N; $i += $Workers) { $ids += $i }
      if ($ids.Count -gt 0) {
        $idArg = $ids -join ','
        $p = Start-Process -FilePath 'node' `
          -ArgumentList @("$ENGINE\tools\render.js", 'segments', $idArg) `
          -WorkingDirectory $DIR `
          -RedirectStandardOutput "seg\log$w.txt" `
          -RedirectStandardError "seg\err$w.txt" `
          -NoNewWindow -PassThru
        $procs += $p
      }
    }

    foreach ($p in $procs) {
      $p.WaitForExit()
      if ($p.ExitCode -ne 0) {
        throw "A render worker failed (exit $($p.ExitCode)), see $DIR\seg\log*.txt and err*.txt"
      }
    }

    $shotFiles = Get-ChildItem -Path 'seg' -Filter 'shot_*.mp4' |
      Where-Object { $_.Name -match '^shot_\d\d\.mp4$' } |
      Sort-Object Name
    if ($shotFiles.Count -ne $N) {
      throw "Expected $N shot segments, got $($shotFiles.Count); see $DIR\seg\log*.txt and err*.txt"
    }

    $listLines = $shotFiles | ForEach-Object { "file '$($_.FullName.Replace('\', '/'))'" }
    [System.IO.File]::WriteAllLines((Join-Path $DIR 'seg\list.txt'), $listLines, (New-Object System.Text.UTF8Encoding($false)))

    ffmpeg -v error -y -f concat -safe 0 -i 'seg/list.txt' -c copy 'silent.mp4'
    if ($LASTEXITCODE -ne 0) { throw "ffmpeg concat failed ($LASTEXITCODE)" }
  }

  Write-Host '== final mux' -ForegroundColor Cyan
  ffmpeg -v error -y -i 'silent.mp4' -i 'audio/mix.wav' -map 0:v -map 1:a -c:v copy `
    -af 'alimiter=limit=0.8:attack=2:release=60,loudnorm=I=-14:TP=-1.5:LRA=9' `
    -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$NAME.part.mp4"
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg final mux failed ($LASTEXITCODE)" }
  Move-Item -Force "$NAME.part.mp4" "$NAME.mp4"
  Write-Host "done: $DIR\$NAME.mp4" -ForegroundColor Green
} finally {
  Pop-Location
}
