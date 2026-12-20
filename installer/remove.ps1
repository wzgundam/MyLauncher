# MyLauncher remove.ps1 (template: tools/build-installer.js puts the messages in and writes dist/.../setup/remove.ps1)
# Removes the installed folder (%LOCALAPPDATA%\Programs\MyLauncher) and the helper. ASCII only.
# The extension itself is removed in chrome://extensions (a script cannot do that).
# -Yes: do not ask and do not wait for Enter (for tests)
# -Target: the folder setup.ps1 -Target used (for tests)
param([switch]$Yes, [string]$Target)

$ErrorActionPreference = 'Stop'

function J([int[]]$codes) { -join ($codes | ForEach-Object { [char]$_ }) }

#@MESSAGES@

$lang = 'ko'
if ((Get-UICulture).TwoLetterISOLanguageName -eq 'ja') { $lang = 'ja' }
function M([string]$k) { $MSG[$k][$lang] }

$code = 0
try {
    $pkg = Split-Path -Parent $PSScriptRoot
    $dst = $Target
    if (-not $dst) { $dst = Join-Path $env:LOCALAPPDATA 'Programs\MyLauncher' }

    Write-Host ''
    Write-Host ('== ' + (M 'rmTitle') + ' ==') -ForegroundColor Cyan
    Write-Host ''
    Write-Host (M 'rmFirst') -ForegroundColor Yellow
    Write-Host ''
    if (-not $Yes) {
        $answer = Read-Host (M 'rmAsk')
        if ($answer -notmatch '^\s*[yY]') {
            Write-Host (M 'rmCancel')
            Write-Host ''
            Read-Host (M 'enter') | Out-Null
            exit 0
        }
    }

    # helper: the installed copy's uninstall.ps1, or the one in this package
    $un = Join-Path $dst 'helper\uninstall.ps1'
    if (-not (Test-Path -LiteralPath $un)) { $un = Join-Path $pkg 'app\helper\uninstall.ps1' }
    if (Test-Path -LiteralPath $un) {
        $ErrorActionPreference = 'Continue'
        & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $un -Quiet 2>&1 | Out-Null
        $ErrorActionPreference = 'Stop'
    }
    if (Test-Path -LiteralPath $dst) { Remove-Item -LiteralPath $dst -Recurse -Force }
    Write-Host (M 'rmDone') -ForegroundColor Green
} catch {
    $code = 1
    Write-Host ''
    Write-Host (M 'rmFail') -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}
if (-not $Yes) {
    Write-Host ''
    Read-Host (M 'enter') | Out-Null
}
exit $code
