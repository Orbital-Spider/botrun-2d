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
  [string]$BarnRoosterId = "fac0d15e-d33e-499b-9c1c-3aac72529387",
  [string]$SpeckledHenId = "934c49a4-737d-45c2-927e-7ec080fb899c",
  [string]$BroodSowId = "46b8ab18-2ffe-4096-adf7-ed8e0c8f94fe",
  [string]$FeralMudbackId = "05ec6e12-2c83-4cff-93e3-e449d1016029",
  [string]$PastureBullId = "7d2ef0fa-8845-4883-b714-266dca56df26",
  [string]$HighlandCowId = "57bf8e08-c30c-480f-bdf3-37b92595be0e",
  [string]$BogSlimeId = "6fca21cf-a5c7-4974-af3c-ee7ba8f67654",
  [string]$AmberOozeId = "89218dbf-8467-47b9-9500-6570c136b8b0",
  [string]$IronbackBoarId = "2aad54e3-46da-423b-a727-221ae74d6ead",
  [string]$WarboarTuskerId = "4ae4ff33-e530-48f9-b83c-41f904f046ec",
  [string]$BlightcapShroomId = "6c5bacbd-f98b-49de-9623-f5d52a3b2863",
  [string]$LanternShroomId = "028b8c68-4845-435d-8a91-ab5f2a299e88",
  [string]$NightfangWidowId = "ab0b09cd-6aff-4003-9d54-78c835024aa9",
  [string]$BonebackSpiderId = "a5d4403c-1527-44a5-b852-408fffe6e5c6",
  [string]$BlackfangWolfId = "c7c54316-57dd-4e15-8ac3-a924b1c09962",
  [string]$AshWarhoundId = "41cf74c7-5901-4e0d-ad5c-e8048d7a5b50",
  [string]$SilverbackGrizzlyId = "c4b72696-a9cf-4414-8d75-31f0bf9482ea",
  [string]$ScarredWarBearId = "b7b8a39c-509a-4693-9ca4-f6a613e53dbb",
  [string]$SkeletonId = "415ecdec-0223-476a-b018-22f9ab889dbf",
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
    [string]$OutFile,
    [string]$StateSubfolder = "Idle"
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

  $stateDir = Join-Path $unpackDir $StateSubfolder
  if (-not (Test-Path $stateDir)) { $stateDir = $unpackDir }
  $rotDir = Join-Path $stateDir "rotations"
  $animRoot = Join-Path $stateDir "animations"

  if ($Cell -le 0) {
    $maxDim = 48
    $allPngs = Get-ChildItem -Path $stateDir -Recurse -Filter "*.png"
    foreach ($pf in $allPngs) {
      $im = [System.Drawing.Image]::FromFile($pf.FullName)
      try {
        if ($im.Width -gt $maxDim) { $maxDim = $im.Width }
        if ($im.Height -gt $maxDim) { $maxDim = $im.Height }
      } finally { $im.Dispose() }
    }
    $Cell = [int]([Math]::Ceiling($maxDim / 4.0) * 4)
  }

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
  $clipInfo = ($animDirs | ForEach-Object {
    $sDir = Join-Path $_.FullName "south"
    $fc = if (Test-Path $sDir) { (Get-ChildItem -File $sDir -Filter "*.png").Count } else { 0 }
    "$($_.Name):${fc}f"
  }) -join ", "
  Write-Host "Packed $OutFile (cell=$Cell, ${sheetW}x${sheetH}, $placed / $($Cols * 8) frames) [$clipInfo]"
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

Pack-Mob -Name "bear" -CharacterId $BearId -Cell 112 -Cols 22 -OutFile "bear.png" -Clips @(
  @{ patterns = @("running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 7 },
  @{ patterns = @("death*", "Death*"); col = 14; count = 8 }
)

Pack-Mob -Name "cow" -CharacterId $CowId -Cell 128 -Cols 21 -OutFile "cow.png" -Clips @(
  @{ patterns = @("walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*", "dying*", "Dying*", "generating*"); col = 15; count = 6 }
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

# --- 18 Pro Flash V3 Mob Variants ---
Pack-Mob -Name "barn-rooster" -CharacterId $BarnRoosterId -Cell 0 -Cols 13 -OutFile "barn-rooster.png" -Clips @(
  @{ patterns = @("walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 6 }
)

Pack-Mob -Name "speckled-hen" -CharacterId $SpeckledHenId -Cell 0 -Cols 7 -OutFile "speckled-hen.png" -Clips @(
  @{ patterns = @("walk*", "Walk*"); col = 1; count = 6 }
)

Pack-Mob -Name "brood-sow" -CharacterId $BroodSowId -Cell 0 -Cols 23 -OutFile "brood-sow.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "feral-mudback" -CharacterId $FeralMudbackId -Cell 0 -Cols 23 -OutFile "feral-mudback.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "pasture-bull" -CharacterId $PastureBullId -Cell 0 -Cols 21 -OutFile "pasture-bull.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*", "dying*", "Dying*", "generating*"); col = 15; count = 6 }
)

Pack-Mob -Name "highland-cow" -CharacterId $HighlandCowId -Cell 0 -Cols 21 -OutFile "highland-cow.png" -Clips @(
  @{ patterns = @("walk*", "Walk*", "run*", "Run*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*", "dying*", "Dying*", "generating*"); col = 15; count = 6 }
)

Pack-Mob -Name "bog-slime" -CharacterId $BogSlimeId -Cell 0 -Cols 25 -OutFile "bog-slime.png" -Clips @(
  @{ patterns = @("hop*", "Hop*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "amber-ooze" -CharacterId $AmberOozeId -Cell 0 -Cols 25 -OutFile "amber-ooze.png" -Clips @(
  @{ patterns = @("hop*", "Hop*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "ironback-boar" -CharacterId $IronbackBoarId -Cell 0 -Cols 23 -OutFile "ironback-boar.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "warboar-tusker" -CharacterId $WarboarTuskerId -Cell 0 -Cols 23 -OutFile "warboar-tusker.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "blightcap-shroom" -CharacterId $BlightcapShroomId -Cell 0 -Cols 25 -OutFile "blightcap-shroom.png" -Clips @(
  @{ patterns = @("move*", "Move*", "walk*", "Walk*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "lantern-shroom" -CharacterId $LanternShroomId -Cell 0 -Cols 25 -OutFile "lantern-shroom.png" -Clips @(
  @{ patterns = @("move*", "Move*", "walk*", "Walk*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "nightfang-widow" -CharacterId $NightfangWidowId -Cell 0 -Cols 25 -OutFile "nightfang-widow.png" -Clips @(
  @{ patterns = @("move*", "Move*", "run*", "Run*", "walk*", "Walk*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "boneback-spider" -CharacterId $BonebackSpiderId -Cell 0 -Cols 25 -OutFile "boneback-spider.png" -Clips @(
  @{ patterns = @("move*", "Move*", "run*", "Run*", "walk*", "Walk*"); col = 1; count = 8 },
  @{ patterns = @("attack*", "Attack*"); col = 9; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 17; count = 8 }
)

Pack-Mob -Name "blackfang-wolf" -CharacterId $BlackfangWolfId -Cell 0 -Cols 23 -OutFile "blackfang-wolf.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*"); col = 1; count = 6 },
  @{ patterns = @("bite*", "Bite*", "attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "ash-warhound" -CharacterId $AshWarhoundId -Cell 0 -Cols 23 -OutFile "ash-warhound.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*"); col = 1; count = 6 },
  @{ patterns = @("bite*", "Bite*", "attack*", "Attack*"); col = 7; count = 8 },
  @{ patterns = @("death*", "Death*"); col = 15; count = 8 }
)

Pack-Mob -Name "silverback-grizzly" -CharacterId $SilverbackGrizzlyId -Cell 0 -Cols 22 -OutFile "silverback-grizzly.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 7 },
  @{ patterns = @("death*", "Death*"); col = 14; count = 8 }
)

Pack-Mob -Name "scarred-war-bear" -CharacterId $ScarredWarBearId -Cell 0 -Cols 22 -OutFile "scarred-war-bear.png" -Clips @(
  @{ patterns = @("run*", "Run*", "running*", "Running*", "walk*", "Walk*"); col = 1; count = 6 },
  @{ patterns = @("attack*", "Attack*"); col = 7; count = 7 },
  @{ patterns = @("death*", "Death*"); col = 14; count = 8 }
)

Pack-Mob -Name "skeleton" -CharacterId $SkeletonId -StateSubfolder "Skeleton_Crypt_B" -Cell 96 -Cols 20 -OutFile "skeleton.png" -Clips @(
  @{ patterns = @("running*", "Running*"); col = 1; count = 6 },
  @{ patterns = @("cross_punch*", "cross-punch*", "Cross_Punch*"); col = 7; count = 6 },
  @{ patterns = @("falling_backward*", "falling-back*", "Falling_Back*"); col = 13; count = 7 }
)
