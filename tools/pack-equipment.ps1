param(
  [string]$CharacterId = "e4c8a309-ec5d-464e-a370-4436361e1f7d",
  [switch]$SkipDownload,
  [switch]$BaseOnly,
  [switch]$SkipExisting
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$cacheDir = Join-Path $root ".botrun-editor\outfit-cache"
$perItemDir = Join-Path $cacheDir "per-item"
$baseZipPath = Join-Path $cacheDir "base.zip"
$baseUnpackDir = Join-Path $cacheDir "base-unpacked"
$outDir = Join-Path $root "game\public\equipment"
$baseOutPath = Join-Path $root "game\human-combat.png"

New-Item -ItemType Directory -Force -Path $cacheDir, $perItemDir, $outDir | Out-Null

# Must match game/experiment/main.ts directions & clips layout (2592x768, 27x8 cells of 96x96).
$sheetCols = 27
$sheetW = $sheetCols * 96
$rowDirs = @("east","south-east","south","south-west","west","north-west","north","north-east")
$baseClips = @(
  @{ patterns = @("running-*", "Running", "running*"); col = 1; count = 6 },
  @{ patterns = @("cross-punch*", "Cross_Punch*", "cross_punch*"); col = 7; count = 6 },
  @{ patterns = @("falling-back-death*", "Falling_Back_Death*", "falling_backward*", "falling*back*"); col = 13; count = 7 },
  @{ patterns = @("high-kick*", "High_Kick*"); col = 20; count = 7 }
)
$groupClips = @(
  @{ groupId = "6ba26760-52fd-4494-8818-5c72588acb90"; col = 1; count = 6 }, # running-6-frames
  @{ groupId = "3f7b5021-fd08-4635-8dfc-22cc89bb270f"; col = 7; count = 6 }, # cross-punch
  @{ groupId = "38140b36-c56f-404a-ac16-f006c0136027"; col = 13; count = 7 }, # falling-back-death
  @{ groupId = "a0ae9e76-53ef-44ea-af9e-44fdf3537ff3"; col = 20; count = 7 }  # high-kick (Cloth legacy)
)

$itemMap = @(
  # Cloth 0*-3* (24 sheets)
  @{ itemId = "dbb84311-b5b0-44af-98eb-d20207402b07"; out = "cloth-head-0.png" },
  @{ itemId = "87b5ad0d-9fa0-40fc-a1dc-72c8a5d4b64d"; out = "cloth-head-1.png" },
  @{ itemId = "559e3b05-9966-449b-8e85-2d40ad2b5404"; out = "cloth-head-2.png" },
  @{ itemId = "9efe0b2e-f04c-492b-b4e7-c6ac41273ab5"; out = "cloth-head-3.png" },
  @{ itemId = "cfd7de8a-b699-4c1c-ad9f-5aff6fae5f7a"; out = "cloth-shoulders-0.png" },
  @{ itemId = "51e46548-1793-494d-9a52-8988bdb1beb4"; out = "cloth-shoulders-1.png" },
  @{ itemId = "dddd6a57-bfec-4041-a8de-0071ef75bf7e"; out = "cloth-shoulders-2.png" },
  @{ itemId = "ff9ee00c-84e0-4e0c-b553-a7c135dbe9f8"; out = "cloth-shoulders-3.png" },
  @{ itemId = "2b86f55d-223d-49f1-be5a-bccb13d00123"; out = "cloth-chest-0.png" },
  @{ itemId = "63b5b67b-1295-43b7-9ea1-26ca7d6b25b0"; out = "cloth-chest-1.png" },
  @{ itemId = "4c6ea296-aee5-4014-95d4-0eb328146da2"; out = "cloth-chest-2.png" },
  @{ itemId = "c25ca900-cdba-431a-b101-d4b9a6f5db4b"; out = "cloth-chest-3.png" },
  @{ itemId = "77ac66b1-c201-4a12-b40c-b6ebcfdf9390"; out = "cloth-hands-0.png" },
  @{ itemId = "ed0e7346-2c93-4f00-9817-f40c4a340fe5"; out = "cloth-hands-1.png" },
  @{ itemId = "db95bb15-f789-47b9-9e17-07a830d4653b"; out = "cloth-hands-2.png" },
  @{ itemId = "4f5d80a1-d040-48d6-a7e5-6a74ccc41ff3"; out = "cloth-hands-3.png" },
  @{ itemId = "5efdbb6f-e7a3-4fe4-a2c1-732925e8df59"; out = "cloth-pants-0.png" },
  @{ itemId = "6237516e-b92d-4de6-9222-6cd5ed0ad222"; out = "cloth-pants-1.png" },
  @{ itemId = "8c18d639-d1b7-491d-9efa-21492974befc"; out = "cloth-pants-2.png" },
  @{ itemId = "c258c6b1-7117-403f-9499-37303f88cbaf"; out = "cloth-pants-3.png" },
  @{ itemId = "9fb1613a-80c0-4dd3-ab75-6081d1bff701"; out = "cloth-boots-0.png" },
  @{ itemId = "faf8c16d-dc6d-41db-a9eb-033c907be565"; out = "cloth-boots-1.png" },
  @{ itemId = "fc6cd926-1380-41c8-b5a7-7d2d01b150f9"; out = "cloth-boots-2.png" },
  @{ itemId = "644ee65d-a65d-40a9-b63a-48a55bbd48b3"; out = "cloth-boots-3.png" },

  # Leather 0*-3* (24 sheets, 3 dressed clips = 160/216 frames)
  @{ itemId = "84194a66-a235-48f4-8c41-4fca8e1bfa0c"; out = "leather-head-0.png" },
  @{ itemId = "ba5482e8-7e84-4895-ae2a-b187bc5862a4"; out = "leather-head-1.png" },
  @{ itemId = "66c35c33-d7cc-4413-9fce-5d025cb5f7d9"; out = "leather-head-2.png" },
  @{ itemId = "6c017197-a84a-4c81-9bc0-18d9e9b21f3d"; out = "leather-head-3.png" },
  @{ itemId = "8a0b4d3f-10de-4786-bc1a-c08191d15d2a"; out = "leather-shoulders-0.png" },
  @{ itemId = "7d49a9fe-ddf6-43d7-bb21-4085f07ae1a0"; out = "leather-shoulders-1.png" },
  @{ itemId = "780471a9-41cd-4dd8-b715-a2a52b1d19a0"; out = "leather-shoulders-2.png" },
  @{ itemId = "2877be72-2a25-4017-8a1d-41dc84cc224d"; out = "leather-shoulders-3.png" },
  @{ itemId = "54ac1171-b6d2-4a17-b535-85e936c27e37"; out = "leather-chest-0.png" },
  @{ itemId = "f600a4a7-7f59-40c9-90f9-368a90ae7a49"; out = "leather-chest-1.png" },
  @{ itemId = "0f552300-e82a-44b0-92eb-93f1cee0fdd0"; out = "leather-chest-2.png" },
  @{ itemId = "77444a8b-eecc-489a-b386-f060d22c6cea"; out = "leather-chest-3.png" },
  @{ itemId = "84f95f60-5d04-451e-9d11-7e6aada81f14"; out = "leather-hands-0.png" },
  @{ itemId = "6f2d5a9f-36e0-4adf-8dfe-b1ac97601bbd"; out = "leather-hands-1.png" },
  @{ itemId = "0443bb3c-b7b0-4bb1-8d89-bcfae34b9a6c"; out = "leather-hands-2.png" },
  @{ itemId = "96a304ac-01df-4c10-9267-3a7115d8cbc5"; out = "leather-hands-3.png" },
  @{ itemId = "0828a0dd-fe71-49e7-bb82-c39b7821c9d9"; out = "leather-pants-0.png" },
  @{ itemId = "50d890fe-7bcb-4e32-b850-1146a071295a"; out = "leather-pants-1.png" },
  @{ itemId = "8848f952-49ab-422c-ae21-b1385f89413c"; out = "leather-pants-2.png" },
  @{ itemId = "019c6d62-ec49-406d-88c9-8393a27c63fe"; out = "leather-pants-3.png" },
  @{ itemId = "467573a7-efc3-4398-bf5e-6fe447024783"; out = "leather-boots-0.png" },
  @{ itemId = "9ee2e6b5-4ad6-4fd4-bd86-9092433be7c8"; out = "leather-boots-1.png" },
  @{ itemId = "7a06c22a-7e20-491c-81fd-d6d8b22135af"; out = "leather-boots-2.png" },
  @{ itemId = "467e9a12-8919-4078-afe4-b60836b0d4f2"; out = "leather-boots-3.png" },

  # Metal 0*-3* (24 sheets, 3 dressed clips = 160/216 frames)
  @{ itemId = "3c1b0361-f7a0-45b2-b2ad-3655e1b76e7a"; out = "metal-head-0.png" },
  @{ itemId = "733d3959-1ee5-478c-b42c-3439acad2503"; out = "metal-head-1.png" },
  @{ itemId = "e9d46aea-9326-495d-8610-6eaf91ba5801"; out = "metal-head-2.png" },
  @{ itemId = "4566ec42-dd38-419a-b441-22e4461556ee"; out = "metal-head-3.png" },
  @{ itemId = "22059db4-67cc-42f9-b016-842244b04501"; out = "metal-shoulders-0.png" },
  @{ itemId = "db2656da-36a8-41a9-91bf-707ffcfbd412"; out = "metal-shoulders-1.png" },
  @{ itemId = "ac29de94-99c0-4d0e-8b29-c7b7bb771172"; out = "metal-shoulders-2.png" },
  @{ itemId = "0ac7f35d-fdfa-4cb5-8b2a-6e407748b05a"; out = "metal-shoulders-3.png" },
  @{ itemId = "6dc3739b-f353-44f1-af45-1c54811f3de9"; out = "metal-chest-0.png" },
  @{ itemId = "e7b35450-866f-4973-b60b-5ae0ad1894c1"; out = "metal-chest-1.png" },
  @{ itemId = "a1776068-3a5a-4be3-af4b-57216f92d6d9"; out = "metal-chest-2.png" },
  @{ itemId = "75b3d9ea-ad54-4615-b8d6-b96510b0fc37"; out = "metal-chest-3.png" },
  @{ itemId = "bbe3598c-de35-47b4-8167-371a3b670e92"; out = "metal-hands-0.png" },
  @{ itemId = "6920824b-a8d9-4272-8368-d28619d7c73c"; out = "metal-hands-1.png" },
  @{ itemId = "142ca5ab-5428-42a4-a26f-6f8fbfaf5716"; out = "metal-hands-2.png" },
  @{ itemId = "3f60f0e2-240d-4368-9f63-0dce186fe46a"; out = "metal-hands-3.png" },
  @{ itemId = "309f9fac-9dc8-4114-8163-31f01b6a6bf0"; out = "metal-pants-0.png" },
  @{ itemId = "1b7be163-6bdd-471a-bbab-4dc59659b299"; out = "metal-pants-1.png" },
  @{ itemId = "0d5ab512-72a6-4d4d-8601-b45b55518016"; out = "metal-pants-2.png" },
  @{ itemId = "abd1a415-b55f-48e2-88a4-8b085cc38060"; out = "metal-pants-3.png" },
  @{ itemId = "562d3f89-ed7c-48ec-b4ac-8c41850b2273"; out = "metal-boots-0.png" },
  @{ itemId = "45f8d600-b957-48f0-a6f4-1819ed1c0339"; out = "metal-boots-1.png" },
  @{ itemId = "783ee1eb-f9cb-437e-979c-21eb78665ce0"; out = "metal-boots-2.png" },
  @{ itemId = "ffefadea-f1f9-4db9-a580-8f3a9952c00b"; out = "metal-boots-3.png" }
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

function Pack-BaseDir([string]$srcRoot, [string]$targetPath, [string]$label) {
  $sheet = [System.Drawing.Bitmap]::new($sheetW, 768, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $gfx = [System.Drawing.Graphics]::FromImage($sheet)
  $gfx.Clear([System.Drawing.Color]::Transparent)
  $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $gfx.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half

  $drawn = 0
  for ($row = 0; $row -lt 8; $row++) {
    $d = $rowDirs[$row]
    if (Draw-Centered $gfx (Join-Path $srcRoot "rotations\$d.png") 0 $row) { $drawn++ }
    $animRoot = Join-Path $srcRoot "animations"
    if (Test-Path $animRoot) {
      $animDirs = Get-ChildItem $animRoot -Directory
      foreach ($clip in $baseClips) {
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

function Download-WithRetry([string]$uri, [string]$dest) {
  for ($attempt = 1; $attempt -le 2; $attempt++) {
    try {
      Invoke-WebRequest -Uri $uri -OutFile $dest
      return
    } catch {
      if ($attempt -eq 2) { throw }
      Write-Warning ("Download retry for $uri after 3s: $($_.Exception.Message)")
      Start-Sleep -Seconds 3
    }
  }
}

function Pack-ItemSpritesheet([string]$itemId, [string]$targetPath, [string]$label) {
  $zipFile = Join-Path $perItemDir "$itemId.zip"
  $unpack = Join-Path $perItemDir $itemId

  if (-not $SkipDownload -or -not (Test-Path $zipFile)) {
    Download-WithRetry "https://api.pixellab.ai/mcp/characters/$CharacterId/spritesheet?outfit=$itemId" $zipFile
  }
  if (Test-Path $unpack) { Remove-Item -Recurse -Force $unpack }
  Expand-Archive -Path $zipFile -DestinationPath $unpack -Force

  $jsonFile = Get-ChildItem -Recurse $unpack -Filter "*.json" | Select-Object -First 1
  $pngFile = Get-ChildItem -Recurse $unpack -Filter "*.png" | Select-Object -First 1
  if (-not $jsonFile -or -not $pngFile) {
    throw "Missing spritesheet JSON or PNG for $label ($itemId)"
  }

  $meta = Get-Content -LiteralPath $jsonFile.FullName -Raw | ConvertFrom-Json
  $rows = $meta.spritesheet.rows
  $rotRow = $rows | Where-Object { $_.type -eq "rotations" } | Select-Object -First 1

  $srcBmp = [System.Drawing.Bitmap]::new($pngFile.FullName)
  $dstBmp = [System.Drawing.Bitmap]::new($sheetW, 768, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $gfx = [System.Drawing.Graphics]::FromImage($dstBmp)
  $gfx.Clear([System.Drawing.Color]::Transparent)
  $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $gfx.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half

  $drawn = 0
  try {
    for ($row = 0; $row -lt 8; $row++) {
      $d = $rowDirs[$row]
      if ($rotRow -and $rotRow.directions) {
        $dirIdx = [Array]::IndexOf([string[]]$rotRow.directions, $d)
        if ($dirIdx -ge 0) {
          $srcRect = [System.Drawing.Rectangle]::new($dirIdx * 96, [int]$rotRow.row * 96, 96, 96)
          $dstRect = [System.Drawing.Rectangle]::new(0, $row * 96, 96, 96)
          $gfx.DrawImage($srcBmp, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
          $drawn++
        }
      }

      foreach ($clip in $groupClips) {
        $animRow = $rows | Where-Object { $_.type -eq "animation" -and $_.animation_group_id -eq $clip.groupId -and $_.direction -eq $d } | Select-Object -First 1
        if (-not $animRow) { continue }
        $fCount = [Math]::Min($clip.count, [int]$animRow.frame_count)
        for ($i = 0; $i -lt $fCount; $i++) {
          $srcRect = [System.Drawing.Rectangle]::new($i * 96, [int]$animRow.row * 96, 96, 96)
          $dstRect = [System.Drawing.Rectangle]::new(($clip.col + $i) * 96, $row * 96, 96, 96)
          $gfx.DrawImage($srcBmp, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
          $drawn++
        }
      }
    }
    $dstBmp.Save($targetPath, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    $gfx.Dispose()
    $dstBmp.Dispose()
    $srcBmp.Dispose()
  }
  Write-Host ("Packed {0} ({1}/{2} frames)" -f $label, $drawn, ($sheetCols * 8))
}

if (-not $SkipExisting -or -not (Test-Path $baseOutPath) -or $BaseOnly) {
  if (-not $SkipDownload -or -not (Test-Path $baseUnpackDir)) {
    Remove-Item -Recurse -Force $baseUnpackDir -ErrorAction SilentlyContinue
    Write-Host "Downloading PixelLab base character group for $CharacterId..."
    Download-WithRetry "https://api.pixellab.ai/mcp/characters/$CharacterId/download" $baseZipPath
    Expand-Archive -Path $baseZipPath -DestinationPath $baseUnpackDir -Force
  }
  $baseRoot = $null
  if (Test-Path (Join-Path $baseUnpackDir "rotations")) {
    $baseRoot = $baseUnpackDir
  } else {
    $idleSub = Get-ChildItem $baseUnpackDir -Directory | Where-Object { $_.Name -eq "Idle" -and (Test-Path (Join-Path $_.FullName "rotations")) } | Select-Object -First 1
    if (-not $idleSub) {
      $idleSub = Get-ChildItem $baseUnpackDir -Directory | Where-Object { $_.Name -notlike "Skeleton*" -and (Test-Path (Join-Path $_.FullName "rotations")) } | Select-Object -First 1
    }
    if ($idleSub) { $baseRoot = $idleSub.FullName }
  }
  if ($baseRoot -and (Test-Path (Join-Path $baseRoot "rotations"))) {
    Pack-BaseDir $baseRoot $baseOutPath "human-combat.png"
  } else {
    Write-Warning "Could not locate Idle rotations/ in $baseUnpackDir"
  }
}

if (-not $BaseOnly) {
  foreach ($entry in $itemMap) {
    $target = Join-Path $outDir $entry.out
    if ($SkipExisting -and (Test-Path $target)) { continue }
    Pack-ItemSpritesheet $entry.itemId $target $entry.out
  }
}
