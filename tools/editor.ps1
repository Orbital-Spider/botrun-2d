$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1')
$root = Split-Path $PSScriptRoot -Parent
$editor = Join-Path $root '.botrun-editor'
$env:CODEX_HOME = Join-Path $editor 'codex'
[void][IO.Directory]::CreateDirectory($env:CODEX_HOME)
$secretFile = Join-Path $editor 'pixellab.dpapi'
if ($args -contains '-Connect') {
    $token = Read-Host 'Paste your PixelLab API token here (hidden)' -AsSecureString
    if ($token.Length -eq 0) { throw 'A PixelLab token is required.' }
    $plain = [System.Net.NetworkCredential]::new('', $token).Password
    $env:PIXELLAB_API_KEY = $plain
    & node (Join-Path $PSScriptRoot 'verify-pixellab.mjs')
    if ($LASTEXITCODE) { throw 'PixelLab did not confirm the connection.' }
    $cli = Get-ChildItem "$editor\extensions\openai.chatgpt-*\bin\windows-x86_64\codex.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (!$cli) { throw 'Install the Codex extension first.' }
    ConvertFrom-SecureString $token | Set-Content -LiteralPath $secretFile
}
if (Test-Path $secretFile) {
    $token = Get-Content -LiteralPath $secretFile | ConvertTo-SecureString
    $env:PIXELLAB_API_KEY = [System.Net.NetworkCredential]::new('', $token).Password
    if ($args -notcontains '-Connect') {
        & node (Join-Path $PSScriptRoot 'verify-pixellab.mjs')
        if ($LASTEXITCODE) { throw 'PixelLab verification failed. Check the error above before replacing the saved token.' }
    }
    $cli = Get-ChildItem "$editor\extensions\openai.chatgpt-*\bin\windows-x86_64\codex.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (!$cli) { throw 'Install the Codex extension first.' }
    & $cli.FullName mcp add pixellab --url https://api.pixellab.ai/mcp --bearer-token-env-var PIXELLAB_API_KEY
    if ($LASTEXITCODE) { throw 'Codex could not register PixelLab.' }
    Write-Host 'PixelLab connected to Botrun Codex.'
}
$profilePath = Join-Path $editor 'botrun-profile'
if (!(Test-Path $profilePath)) {
    [void][IO.Directory]::CreateDirectory((Join-Path $profilePath 'User'))
    $settings = Join-Path $editor 'profile\User\settings.json'
    if (Test-Path $settings) { Copy-Item $settings (Join-Path $profilePath 'User\settings.json') }
}
& code.cmd --user-data-dir "$profilePath" --extensions-dir "$editor\extensions" "$root"
