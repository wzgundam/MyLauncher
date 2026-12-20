# MyLauncher uninstall.ps1
# Removes everything install.ps1 created. ASCII only.

# -Quiet: no messages and no Enter prompt (used by the package uninstaller)
param([switch]$Quiet)

$ErrorActionPreference = 'Stop'

function J([int[]]$codes) { -join ($codes | ForEach-Object { [char]$_ }) }

try {
    $appDir = Split-Path -Parent $PSScriptRoot
    $base = Join-Path $env:LOCALAPPDATA 'MyLauncher'
    $key = 'HKCU:\Software\Classes\mylauncher'

    # every app folder that used the helper
    $dirs = @($appDir)
    $dirFile = Join-Path $base 'appdir.txt'
    if (Test-Path -LiteralPath $dirFile) { $dirs += @([IO.File]::ReadAllLines($dirFile) | ForEach-Object { $_.Trim() } | Where-Object { $_ }) }

    if (Test-Path $key) { Remove-Item -Path $key -Recurse -Force }
    if (Test-Path -LiteralPath $base) { Remove-Item -LiteralPath $base -Recurse -Force }
    foreach ($d in ($dirs | Select-Object -Unique)) {
        foreach ($f in @('helper-token.js', 'helper-result.js')) {
            $p = Join-Path $d $f
            if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Force }
        }
    }
    if ($Quiet) { exit 0 }
    Write-Host ''
    Write-Host (J 0x88DC,0x52A9,0x30B9,0x30AF,0x30EA,0x30D7,0x30C8,0x306E,0x767B,0x9332,0x3092,0x6D88,0x3057,0x307E,0x3057,0x305F,0x3002)
    Write-Host (J 0x62E1,0x5F35,0x6A5F,0x80FD,0x306E,0x753B,0x9762,0x3067,0x30DE,0x30A4,0x30E9,0x30F3,0x30C1,0x30E3,0x30FC,0x306E,0x0020,0x21BB,0xFF08,0x518D,0x8AAD,0x307F,0x8FBC,0x307F,0xFF09,0x3092,0x62BC,0x3057,0x3066,0x304F,0x3060,0x3055,0x3044,0x3002)
} catch {
    if ($Quiet) { Write-Error $_.Exception.Message; exit 1 }
    Write-Host ''
    Write-Host (J 0x6D88,0x305B,0x307E,0x305B,0x3093,0x3067,0x3057,0x305F,0x003A) -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}
Write-Host ''
Read-Host (J 0x0045,0x006E,0x0074,0x0065,0x0072,0x0020,0x30AD,0x30FC,0x3067,0x9589,0x3058,0x307E,0x3059) | Out-Null
