param(
  [string]$CharacterId = "e4c8a309-ec5d-464e-a370-4436361e1f7d",
  [switch]$SkipDownload
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$cacheDir = Join-Path $root ".botrun-editor\outfit-cache"
$zipPath = Join-Path $cacheDir "outfit.zip"
$unpackDir = Join-Path $cacheDir "unpacked"
$baseZipPath = Join-Path $cacheDir "base.zip"
$baseUnpackDir = Join-Path $cacheDir "base-unpacked"
$outDir = Join-Path $root "game\public\equipment"
$baseOutPath = Join-Path $root "game\human-combat.png"

New-Item -ItemType Directory -Force -Path $cacheDir, $outDir | Out-Null
if (-not $SkipDownload) {
  Remove-Item -Recurse -Force $unpackDir, $baseUnpackDir -ErrorAction SilentlyContinue
  Write-Host "Downloading PixelLab base character for $CharacterId..."
  Invoke-WebRequest -Uri "https://api.pixellab.ai/mcp/characters/$CharacterId/download" -OutFile $baseZipPath
  Expand-Archive -Path $baseZipPath -DestinationPath $baseUnpackDir -Force

  Write-Host "Downloading PixelLab outfit layers for $CharacterId..."
  Invoke-WebRequest -Uri "https://api.pixellab.ai/mcp/characters/$CharacterId/outfit" -OutFile $zipPath
  Expand-Archive -Path $zipPath -DestinationPath $unpackDir -Force
}

# Must match game/experiment/main.ts directions & clips layout (2592x768, 27x8 cells of 96x96).
$sheetCols = 27
$sheetW = $sheetCols * 96
$rowDirs = @("east","south-east","south","south-west","west","north-west","north","north-east")
$clips = @(
  @{ patterns = @("running-*", "Running"); col = 1; count = 6 },
  @{ patterns = @("cross-punch*", "Cross_Punch*"); col = 7; count = 6 },
  @{ patterns = @("falling-back-death*", "Falling_Back_Death*"); col = 13; count = 7 },
  @{ patterns = @("high-kick*", "High_Kick*"); col = 20; count = 7 }
)

$itemMap = @(
  @{ pattern = "head-cloth-cap-0*"; out = "cloth-head-0.png" },
  @{ pattern = "head-cloth-helmet-1*"; out = "cloth-head-1.png" },
  @{ pattern = "head-thick-cloth-helmet-2*"; out = "cloth-head-2.png" },
  @{ pattern = "head-thick-padded-cloth-helmet-3*"; out = "cloth-head-3.png" },
  @{ pattern = "shoulders-cloth-covers-0*"; out = "cloth-shoulders-0.png" },
  @{ pattern = "shoulders-cloth-guards-1*"; out = "cloth-shoulders-1.png" },
  @{ pattern = "shoulders-thick-cloth-guards-2*"; out = "cloth-shoulders-2.png" },
  @{ pattern = "shoulders-thick-padded-cloth-guards-3*"; out = "cloth-shoulders-3.png" },
  @{ pattern = "top-cloth-shirt-0*"; out = "cloth-chest-0.png" },
  @{ pattern = "top-cloth-tunic-1*"; out = "cloth-chest-1.png" },
  @{ pattern = "top-thick-cloth-tunic-2*"; out = "cloth-chest-2.png" },
  @{ pattern = "top-thick-padded-cloth-tunic-3*"; out = "cloth-chest-3.png" },
  @{ pattern = "hands-cloth-wraps-0*"; out = "cloth-hands-0.png" },
  @{ pattern = "hands-cloth-gloves-1*"; out = "cloth-hands-1.png" },
  @{ pattern = "hands-thick-cloth-gloves-2*"; out = "cloth-hands-2.png" },
  @{ pattern = "hands-thick-padded-cloth-gloves-3*"; out = "cloth-hands-3.png" },
  @{ pattern = "bottoms-cloth-shorts-0*"; out = "cloth-pants-0.png" },
  @{ pattern = "bottoms-cloth-pants-1*"; out = "cloth-pants-1.png" },
  @{ pattern = "bottoms-thick-cloth-pants-2*"; out = "cloth-pants-2.png" },
  @{ pattern = "bottoms-thick-padded-cloth-pants-3*"; out = "cloth-pants-3.png" },
  @{ pattern = "shoes-cloth-straps-0*"; out = "cloth-boots-0.png" },
  @{ pattern = "shoes-cloth-shoes-1*"; out = "cloth-boots-1.png" },
  @{ pattern = "shoes-thick-cloth-shoes-2*"; out = "cloth-boots-2.png" },
  @{ pattern = "shoes-thick-padded-cloth-shoes-3*"; out = "cloth-boots-3.png" }
)

function Draw-Centered($gfx, [string]$filePath, [int]$col, [int]$row) {
  if (-not (Test-Path $filePath)) { return $false }
  $img = [System.Drawing.Bitmap]::new($filePath)
  try {
    $dx = [int]((96 - $img.Width) / 2)
    $dy = [int]((96 - $img.Height) / 2)
    $gfx.DrawImage($img, $col * 96 + $dx, $row * 96 + $dy, $img.Width, $img.Height)
  } finally {
    $img.Dispose()
  }
  return $true
}

function Pack-SourceDir([string]$srcRoot, [string]$targetPath, [string]$label) {
  $sheet = [System.Drawing.Bitmap]::new($sheetW, 768, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $gfx = [System.Drawing.Graphics]::FromImage($sheet)
  $gfx.Clear([System.Drawing.Color]::Transparent)

  $drawn = 0
  for ($row = 0; $row -lt 8; $row++) {
    $d = $rowDirs[$row]
    if (Draw-Centered $gfx (Join-Path $srcRoot "rotations\$d.png") 0 $row) { $drawn++ }

    $animRoot = Join-Path $srcRoot "animations"
    if (Test-Path $animRoot) {
      $animDirs = Get-ChildItem $animRoot -Directory
      foreach ($clip in $clips) {
        $animDir = $null
        foreach ($pat in $clip.patterns) {
          $animDir = $animDirs | Where-Object { $_.Name -like $pat } | Select-Object -First 1
          if ($animDir) { break }
        }
        if (-not $animDir) { continue }
        for ($i = 0; $i -lt $clip.count; $i++) {
          $frame = Join-Path $animDir.FullName ("$d\frame_{0:D3}.png" -f $i)
          if (Draw-Centered $gfx $frame ($clip.col + $i) $row) { $drawn++ }
        }
      }
    }
  }

  $gfx.Dispose()
  $sheet.Save($targetPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $sheet.Dispose()
  Write-Host ("Packed {0} ({1}/{2} frames)" -f $label, $drawn, ($sheetCols * 8))
}

# Pack base character mannequin sheet (handles root or single-state subfolder layout).
$baseRoot = $baseUnpackDir
if (-not (Test-Path (Join-Path $baseRoot "rotations"))) {
  $sub = Get-ChildItem $baseUnpackDir -Directory | Where-Object { Test-Path (Join-Path $_.FullName "rotations") } | Select-Object -First 1
  if ($sub) { $baseRoot = $sub.FullName }
}
if (Test-Path (Join-Path $baseRoot "rotations")) {
  Pack-SourceDir $baseRoot $baseOutPath "human-combat.png"
} else {
  Write-Warning "Could not locate rotations/ in $baseUnpackDir"
}

$itemDirs = Get-ChildItem (Join-Path $unpackDir "items") -Directory
foreach ($entry in $itemMap) {
  $src = $itemDirs | Where-Object { $_.Name -like $entry.pattern } | Select-Object -First 1
  if (-not $src) {
    Write-Warning "Skipping missing item matching $($entry.pattern)"
    continue
  }
  Pack-SourceDir $src.FullName (Join-Path $outDir $entry.out) $entry.out
}
