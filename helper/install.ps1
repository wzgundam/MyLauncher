# MyLauncher install.ps1
# Registers the mylauncher:// protocol for the current user only (no admin rights needed).
# ASCII only (Windows PowerShell 5.1 reads BOM-less files as Shift_JIS). Japanese text is built from char codes.

# -Quiet: no messages and no Enter prompt (used by setup.ps1)
param([switch]$Quiet)

$ErrorActionPreference = 'Stop'

function J([int[]]$codes) { -join ($codes | ForEach-Object { [char]$_ }) }

try {
    $appDir = Split-Path -Parent $PSScriptRoot
    $base = Join-Path $env:LOCALAPPDATA 'MyLauncher'
    New-Item -ItemType Directory -Force -Path $base | Out-Null

    # 1) copy the handler
    $handler = Join-Path $base 'open-handler.ps1'
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'open-handler.ps1') -Destination $handler -Force

    # 2) token (reuse if it already exists)
    $tokenFile = Join-Path $base 'token.txt'
    $token = ''
    if (Test-Path -LiteralPath $tokenFile) { $token = ([IO.File]::ReadAllText($tokenFile)).Trim().ToLower() }
    if ($token -notmatch '^[0-9a-f]{32}$') {
        $bytes = New-Object byte[] 16
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        $token = -join ($bytes | ForEach-Object { $_.ToString('x2') })
        [IO.File]::WriteAllText($tokenFile, $token, (New-Object Text.UTF8Encoding $false))
    }
    $utf8 = New-Object Text.UTF8Encoding $false
    [IO.File]::WriteAllText((Join-Path $appDir 'helper-token.js'), "window.LAUNCHER_HELPER_TOKEN = `"$token`";`r`n", $utf8)

    # 3) remember the app folder (one per line; folders that no longer exist are dropped)
    $dirFile = Join-Path $base 'appdir.txt'
    $dirs = @()
    if (Test-Path -LiteralPath $dirFile) {
        $dirs = @([IO.File]::ReadAllLines($dirFile) | ForEach-Object { $_.Trim() } | Where-Object { $_ -and ($_ -ne $appDir) -and (Test-Path -LiteralPath $_ -PathType Container) })
    }
    $dirs = @($appDir) + $dirs
    [IO.File]::WriteAllText($dirFile, (($dirs -join "`r`n") + "`r`n"), $utf8)

    # 4) register the protocol
    $key = 'HKCU:\Software\Classes\mylauncher'
    if (Test-Path $key) { Remove-Item -Path $key -Recurse -Force }
    New-Item -Path $key -Force | Out-Null
    Set-ItemProperty -Path $key -Name '(default)' -Value 'URL:MyLauncher Protocol'
    New-ItemProperty -Path $key -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
    New-Item -Path "$key\shell\open\command" -Force | Out-Null
    $cmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $handler + '" "%1"'
    Set-ItemProperty -Path "$key\shell\open\command" -Name '(default)' -Value $cmd

    if ($Quiet) { exit 0 }
    Write-Host ''
    Write-Host (J 0x88DC,0x52A9,0x30B9,0x30AF,0x30EA,0x30D7,0x30C8,0x3092,0x767B,0x9332,0x3057,0x307E,0x3057,0x305F,0x3002)
    Write-Host ('  ' + $base)
    Write-Host ''
    Write-Host (J 0x6B21,0x306B,0x3001,0x30D6,0x30E9,0x30A6,0x30B6,0x30FC,0x306E,0x62E1,0x5F35,0x6A5F,0x80FD,0x306E,0x753B,0x9762,0x3067,0x30DE,0x30A4,0x30E9,0x30F3,0x30C1,0x30E3,0x30FC,0x306E,0x0020,0x21BB,0xFF08,0x518D,0x8AAD,0x307F,0x8FBC,0x307F,0xFF09,0x3092,0x62BC,0x3057,0x3001)
    Write-Host (J 0x300C,0x2699,0x0020,0x8A2D,0x5B9A,0x300D,0x306E,0x300C,0x30ED,0x30FC,0x30AB,0x30EB,0x30D1,0x30B9,0x300D,0x306B,0x30C1,0x30A7,0x30C3,0x30AF,0x3092,0x5165,0x308C,0x3066,0x304F,0x3060,0x3055,0x3044,0x3002)
    Write-Host (J 0x521D,0x3081,0x3066,0x958B,0x304F,0x3068,0x304D,0x306B,0x30D6,0x30E9,0x30A6,0x30B6,0x30FC,0x304C,0x78BA,0x8A8D,0x3092,0x51FA,0x3057,0x305F,0x3089,0x3001,0x300C,0x5E38,0x306B,0x8A31,0x53EF,0x300D,0x306B,0x3057,0x3066,0x958B,0x3044,0x3066,0x304F,0x3060,0x3055,0x3044,0x3002)
} catch {
    if ($Quiet) { Write-Error $_.Exception.Message; exit 1 }
    Write-Host ''
    Write-Host (J 0x767B,0x9332,0x3067,0x304D,0x307E,0x305B,0x3093,0x3067,0x3057,0x305F,0x003A) -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}
Write-Host ''
Read-Host (J 0x0045,0x006E,0x0074,0x0065,0x0072,0x0020,0x30AD,0x30FC,0x3067,0x9589,0x3058,0x307E,0x3059) | Out-Null
