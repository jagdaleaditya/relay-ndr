$ErrorActionPreference = "Stop"
function Read-PrivateValue([string]$Prompt) {
    $secret = Read-Host $Prompt -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    try {
        [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)))
    } finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $secret.Dispose()
    }
}
if (Test-Path .env.cloud) { throw "Private configuration already exists. Do not recreate it." }
$uri = Read-PrivateValue "Paste the original Session pooler URI with [YOUR-PASSWORD]"
$password = Read-PrivateValue "Paste only the actual database password"
try {
    "$uri|$password" | node --import tsx scripts/cloud.ts init
    if ($LASTEXITCODE -ne 0) { throw "Cloud setup stopped." }
} finally {
    Remove-Variable uri,password
}
