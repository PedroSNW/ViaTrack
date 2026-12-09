param([switch] $Copy)

$ErrorActionPreference = 'Stop'
$secretPath = Join-Path $PSScriptRoot '../.env.flespi-webhook.dpapi'

if (-not (Test-Path -LiteralPath $secretPath)) {
    $bytes = New-Object byte[] 32
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
    $value = [Convert]::ToBase64String($bytes)
    $encrypted = ConvertTo-SecureString -String $value -AsPlainText -Force | ConvertFrom-SecureString
    $encrypted | Set-Content -LiteralPath $secretPath -Encoding ascii
}

if ($Copy) {
    $stored = Get-Content -LiteralPath $secretPath -Raw | ConvertTo-SecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($stored)
    try {
        Set-Clipboard -Value ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer))
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
    Write-Output 'FLESPI_WEBHOOK_SECRET copiado para a area de transferencia.'
}
