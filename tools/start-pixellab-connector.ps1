$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSHOME 'Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1')
$root = Split-Path $PSScriptRoot -Parent
$secretFile = Join-Path $root '.botrun-editor\pixellab.dpapi'
$token = $null
if (Test-Path -LiteralPath $secretFile) {
    try { $token = Get-Content -LiteralPath $secretFile | ConvertTo-SecureString }
    catch { Write-Host 'The existing token is not readable by this Windows account.' }
}
$newToken = $null -eq $token
if ($newToken) {
    $token = Read-Host 'Paste your PixelLab API token (hidden)' -AsSecureString
    if (!$token.Length) { throw 'A PixelLab API token is required.' }
}
$env:PIXELLAB_API_KEY = [Net.NetworkCredential]::new('', $token).Password
try {
    & node (Join-Path $PSScriptRoot 'verify-pixellab.mjs')
    if ($LASTEXITCODE) { throw 'PixelLab credential verification failed. Check or renew the API token.' }
    if ($newToken) {
        ConvertFrom-SecureString $token | Set-Content -LiteralPath $secretFile
    }
    & node (Join-Path $PSScriptRoot 'pixellab-local-connector.mjs')
    if ($LASTEXITCODE) { throw 'PixelLab local connector startup failed.' }
} finally {
    Remove-Item Env:PIXELLAB_API_KEY -ErrorAction SilentlyContinue
}
