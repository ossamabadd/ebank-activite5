$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root '.env.keycloak'
$runtime = Join-Path $root '.runtime'
$postmanFile = Join-Path $runtime 'Keycloak.local.postman_environment.json'
$utf8 = [Text.UTF8Encoding]::new($false)
$keys = [ordered]@{
    admin_password  = 'KEYCLOAK_ADMIN_PASSWORD'
    password        = 'FACTURE_SARA_PASSWORD'
    editor_password = 'FACTURE_YASSINE_PASSWORD'
    client_secret   = 'FACTURE_CLIENT_SECRET'
}

# Generate once. A subsequent start reuses the credentials in the persistent realm.
if (-not (Test-Path -LiteralPath $envFile)) {
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $bytes = [byte[]]::new(24)
        $lines = foreach ($name in $keys.Values) {
            $random.GetBytes($bytes)
            $name + '=' + [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
        }
        $stream = [IO.File]::Open($envFile, 'CreateNew', 'Write', 'None')
        try {
            $data = $utf8.GetBytes(($lines -join [Environment]::NewLine) + [Environment]::NewLine)
            $stream.Write($data, 0, $data.Length)
        } finally { $stream.Dispose() }
    } finally { $random.Dispose() }
}

$lines = Get-Content -LiteralPath $envFile
$values = foreach ($entry in $keys.GetEnumerator()) {
    $name = $entry.Value
    $line = @($lines | Where-Object { $_.StartsWith("$name=") })
    if ($line.Count -ne 1 -or $line[0] -cnotmatch '^[A-Z_]+=[A-Za-z0-9_-]{24,}$') {
        throw "Missing or invalid $name in .env.keycloak. Keep the file that matches your Keycloak volume."
    }
    @{ key = $entry.Key; value = $line[0].Substring($name.Length + 1); type = 'secret'; enabled = $true }
}
$environment = @{
    name = 'Facture - local'
    values = $values
    _postman_variable_scope = 'environment'
} | ConvertTo-Json -Depth 4
[IO.Directory]::CreateDirectory($runtime) | Out-Null
[IO.File]::WriteAllText($postmanFile, $environment, $utf8)
Write-Host 'Local credentials in .env.keycloak. Keep this file and the .runtime Postman environment private.'
Write-Host 'Existing Keycloak users and clients are unchanged by this script.'
