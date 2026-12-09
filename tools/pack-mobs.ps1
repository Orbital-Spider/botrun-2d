param(
  [string]$SlimeId = "0784b22a-a182-4cf9-b2f1-bc41cd93da1b",
  [string]$WolfId = "06d34116-692b-49cf-98aa-aa381446cfb3",
  [string]$BearId = "b5c50a7a-eb17-4893-a0e0-29c4383ee7da",
  [string]$CowId = "aadb564f-4d24-4cd7-a117-f24134e9d1db",
  [string]$PigId = "60ac92aa-69ba-4aca-8286-6f1d472df693",
  [string]$BoarId = "7a7d586e-5e23-434a-9407-08d204726315",
  [string]$SpiderId = "9d3bffa1-7d81-45d8-acdc-ca2d364eb608",
  [string]$ShroomId = "7c2288e3-d825-4218-8a13-0afda65716dc",
  [string]$GoblinTraderId = "bceb2155-9e3f-43e6-96be-29af56a26d48",
  [string]$TraderMuleId = "0e7701c2-5905-4955-b9c9-709feb7d8daf",
  [string]$ChickenId = "7c6d417e-d968-4806-baae-546e5cc8664d",
  [string]$Only = "",
  [switch]$SkipDownload
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$cacheDir = Join-Path $root ".botrun-editor\mob-cache"
$outDir = Join-Path $root "game\public\mobs"
New-Item -ItemType Directory -Force -Path $cacheDir, $outDir | Out-Null

$rowDirs = @("east","south-east","south","south-west","west","north-west","north","north-east")
$dirFallback = @{
  "south-east" = @("south-east", "east", "south")
  "south-west" = @("south-west", "west", "south")
  "north-east" = @("north-east", "east", "north", "south")
  "north-west" = @("north-west", "west", "north", "south")
  "east"       = @("east", "south")
  "west"       = @("west", "south")
  "north"      = @("north", "south")
  "south"      = @("south")
}

function Pack-Mob {
  param(
    [string]$Name,
    [string]$CharacterId,
    [int]$Cell,
    [int]$Cols,
    [array]$Clips,
    [string]$OutFile
  )

  $onlyList = if ($Only) { $Only.Split(",") | ForEach-Object { $_.Trim() } } else { @() }
  if ($onlyList.Count -gt 0 -and ($onlyList -notcontains $Name)) { return }

  $zipPath = Join-Path $cacheDir "$Name.zip"
  $unpackDir = Join-Path $cacheDir "$Name-unpacked"
  if (-not $SkipDownload) {
    Remove-Item -Recurse -Force $unpackDir -ErrorAction SilentlyContinue
    Write-Host "Downloading $Name ($CharacterId)..."
    Invoke-WebRequest -Uri "https://api.pixellab.ai/mcp/characters/$CharacterId/download" -OutFile $zipPath
    Expand-Archive -Path $zipPath -DestinationPath $unpackDir -Force
  }

  $stateDir = Join-Path $unpackDir "Idle"
  if (-not (Test-Path $stateDir)) { $stateDir = $unpackDir }
  $rotDir = Join-Path $stateDir "rotations"
  $animRoot = Join-Path $stateDir "animations"

  $sheetW = $Cols * $Cell
  $sheetH = 8 * $Cell
  $bmp = New-Object System.Drawing.Bitmap($sheetW, $sheetH, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
  $g.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
  $g.Clear([System.Drawing.Color]::Transparent)

  function Draw-Centered {
    param([string]$ImgPath, [int]$Col, [int]$Row)
    $src = [System.Drawing.Image]::FromFile($ImgPath)
    try {
      $drawW = $src.Width
      $drawH = $src.Height
      if ($drawW -gt $Cell -or $drawH -gt $Cell) {
        $scale = [Math]::Min($Cell / $drawW, $Cell / $drawH)
        $drawW = [int][Math]::Floor($drawW * $scale)
        $drawH = [int][Math]::Floor($drawH * $scale)
      }
      $ox = $Col * $Cell + [int][Math]::Floor(($Cell - $drawW) / 2)
      $oy = $Row * $Cell + [int][Math]::Floor(($Cell - $drawH) / 2)
      $g.DrawImage($src, $ox, $oy, $drawW, $drawH)
    } finally {
      $src.Dispose()
    }
  }

  $placed = 0
  # Idle (col 0)
  for ($r = 0; $r -lt 8; $r++) {
    $d = $rowDirs[$r]
    foreach ($cand in $dirFallback[$d]) {
      $p = Join-Path $rotDir "$cand.png"
      if (Test-Path $p) {
        Draw-Centered $p 0 $r
        $placed++
        break
      }
    }
  }

  $animDirs = if (Test-Path $animRoot) { Get-ChildItem -Directory $animRoot } else { @() }
  foreach ($clip in $Clips) {
    $matchDir = $null
    foreach ($pat in $clip.patterns) {
      $matchDir = $animDirs | Where-Object { $_.Name -like $pat } | Select-Object -First 1
      if ($matchDir) { break }
    }
    if (-not $matchDir) {
      Write-Warning "$Name missing clip matching $($clip.patterns -join ', ')"
      continue
    }
    for ($r = 0; $r -lt 8; $r++) {
      $d = $rowDirs[$r]
      $srcDir = $null
      foreach ($cand in $dirFallback[$d]) {
        $tryDir = Join-Path $matchDir.FullName $cand
        if (Test-Path $tryDir) { $srcDir = $tryDir; break }
      }
      if (-not $srcDir) { continue }
      $frames = Get-ChildItem -File $srcDir -Filter "*.png" | Sort-Object Name
      for ($f = 0; $f -lt [Math]::Min($clip.count, $frames.Count); $f++) {
        Draw-Centered $frames[$f].FullName ($clip.col + $f) $r
        $placed++
      }
    }
  }

  $g.Dispose()
  $outPath = Join-Path $outDir $OutFile
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Host "Packed $OutFile ($sheetW x $sheetH, $placed / $($Cols * 8) frames)"
}

Pack-Mob -Name "slime" -CharacterId $SlimeId -Cell 64 -Cols 25 -OutFile "slime.png" -Clips @(
  @{ patterns = @("hop*", "Hop*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*", "lunge*", "Lunge*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "wolf" -CharacterId $WolfId -Cell 96 -Cols 23 -OutFile "wolf.png" -Clips @(
  @{ patterns = @("running*", "Running*"); col = 1; count = 6 },
  @{ patterns = @("bite*", "Bite*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "bear" -CharacterId $BearId -Cell 80 -Cols 22 -OutFile "bear.png" -Clips @(
  @{ patterns = @("running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 7 },
  @{ patterns = @("death*", "Death*"); col = 14; count = 8 }
)

Pack-Mob -Name "cow" -CharacterId $CowId -Cell 80 -Cols 21 -OutFile "cow.png" -Clips @(
  @{ patterns = @("walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*", "dying*", "Dying*"); col = 15; count = 6 }
)

Pack-Mob -Name "pig" -CharacterId $PigId -Cell 64 -Cols 23 -OutFile "pig.png" -Clips @(
  @{ patterns = @("run*", "Run*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "boar" -CharacterId $BoarId -Cell 72 -Cols 23 -OutFile "boar.png" -Clips @(
  @{ patterns = @("run*", "Run*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "spider" -CharacterId $SpiderId -Cell 72 -Cols 25 -OutFile "spider.png" -Clips @(
  @{ patterns = @("move*", "Move*", "run*", "Run*", "walk*", "Walk*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "shroom" -CharacterId $ShroomId -Cell 64 -Cols 25 -OutFile "shroom.png" -Clips @(
  @{ patterns = @("move*", "Move*", "walk*", "Walk*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "goblin-trader" -CharacterId $GoblinTraderId -Cell 48 -Cols 7 -OutFile "goblin-trader.png" -Clips @(
  @{ patterns = @("walk*", "Walk*"); col = 1; count = 6 }
)

Pack-Mob -Name "trader-mule" -CharacterId $TraderMuleId -Cell 52 -Cols 7 -OutFile "trader-mule.png" -Clips @(
  @{ patterns = @("walk*", "Walk*"); col = 1; count = 6 }
)

Pack-Mob -Name "chicken" -CharacterId $ChickenId -Cell 48 -Cols 7 -OutFile "chicken.png" -Clips @(
  @{ patterns = @("walk*", "Walk*"); col = 1; count = 6 }
)
