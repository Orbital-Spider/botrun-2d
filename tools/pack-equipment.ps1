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
$outDir = Join-Path $root "game\public\equipment"

New-Item -ItemType Directory -Force -Path $cacheDir, $outDir | Out-Null
if (-not $SkipDownload) {
  Remove-Item -Recurse -Force $unpackDir -ErrorAction SilentlyContinue
  Write-Host "Downloading PixelLab outfit layers for $CharacterId..."
  Invoke-WebRequest -Uri "https://api.pixellab.ai/mcp/characters/$CharacterId/outfit" -OutFile $zipPath
  Expand-Archive -Path $zipPath -DestinationPath $unpackDir -Force
}

# Must match game/experiment/main.ts directions & clips layout (1920x768, 20x8 cells of 96x96).
$rowDirs = @("east","south-east","south","south-west","west","north-west","north","north-east")
$clips = @(
  @{ prefix = "running-*"; col = 1; count = 6 },
  @{ prefix = "cross-punch-*"; col = 7; count = 6 },
  @{ prefix = "falling-back-death-*"; col = 13; count = 7 }
)

$itemMap = @(
  @{ pattern = "hands-cloth-wraps-0*"; out = "cloth-hands-0.png" },
  @{ pattern = "hands-cloth-gloves-1*"; out = "cloth-hands-1.png" },
  @{ pattern = "hands-thick-cloth-gloves-2*"; out = "cloth-hands-2.png" },
  @{ pattern = "hands-thick-padded-cloth-gloves-3*"; out = "cloth-hands-3.png" }
)

$itemDirs = Get-ChildItem (Join-Path $unpackDir "items") -Directory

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

foreach ($entry in $itemMap) {
  $src = $itemDirs | Where-Object { $_.Name -like $entry.pattern } | Select-Object -First 1
  if (-not $src) {
    Write-Warning "Skipping missing item matching $($entry.pattern)"
    continue
  }

  $sheet = [System.Drawing.Bitmap]::new(1920, 768, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $gfx = [System.Drawing.Graphics]::FromImage($sheet)
  $gfx.Clear([System.Drawing.Color]::Transparent)

  $drawn = 0
  for ($row = 0; $row -lt 8; $row++) {
    $d = $rowDirs[$row]
    if (Draw-Centered $gfx (Join-Path $src.FullName "rotations\$d.png") 0 $row) { $drawn++ }

    $animRoot = Join-Path $src.FullName "animations"
    if (Test-Path $animRoot) {
      $animDirs = Get-ChildItem $animRoot -Directory
      foreach ($clip in $clips) {
        $animDir = $animDirs | Where-Object { $_.Name -like $clip.prefix } | Select-Object -First 1
        if (-not $animDir) { continue }
        for ($i = 0; $i -lt $clip.count; $i++) {
          $frame = Join-Path $animDir.FullName ("$d\frame_{0:D3}.png" -f $i)
          if (Draw-Centered $gfx $frame ($clip.col + $i) $row) { $drawn++ }
        }
      }
    }
  }

  $gfx.Dispose()
  $outPath = Join-Path $outDir $entry.out
  $sheet.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $sheet.Dispose()
  Write-Host ("Packed {0} ({1}/160 frames)" -f $entry.out, $drawn)
}
