# MyLauncher setup.ps1 (template: tools/build-installer.js puts the messages in and writes dist/.../setup/setup.ps1)
# Copies the extension to %LOCALAPPDATA%\Programs\MyLauncher, registers the helper, then opens chrome://extensions.
# No admin rights needed. ASCII only (Windows PowerShell 5.1 reads BOM-less files as Shift_JIS).
# -NoOpen: do not open Chrome / Explorer / the guide and do not wait for Enter (for tests)
# -Target: install somewhere else (for tests)
param([switch]$NoOpen, [string]$Target)

$ErrorActionPreference = 'Stop'

function J([int[]]$codes) { -join ($codes | ForEach-Object { [char]$_ }) }

#@MESSAGES@

$lang = 'ko'
if ((Get-UICulture).TwoLetterISOLanguageName -eq 'ja') { $lang = 'ja' }
function M([string]$k) { $MSG[$k][$lang] }

function Find-Chrome {
    $keys = @(
        'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe',
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe',
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe'
    )
    foreach ($k in $keys) {
        try {
            $p = (Get-ItemProperty -LiteralPath $k -ErrorAction Stop).'(default)'
            if ($p) { $p = $p.Trim('"') }
            if ($p -and (Test-Path -LiteralPath $p)) { return $p }
        } catch { }
    }
    $paths = @(
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
    )
    if (${env:ProgramFiles(x86)}) { $paths += (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe') }
    foreach ($p in $paths) { if (Test-Path -LiteralPath $p) { return $p } }
    return $null
}

$code = 0
try {
    $pkg = Split-Path -Parent $PSScriptRoot
    $src = Join-Path $pkg 'app'
    $dst = $Target
    if (-not $dst) { $dst = Join-Path $env:LOCALAPPDATA 'Programs\MyLauncher' }

    Write-Host ''
    Write-Host ('== ' + (M 'title') + ' ==') -ForegroundColor Cyan
    Write-Host ''
    if (-not (Test-Path -LiteralPath (Join-Path $src 'manifest.json'))) { throw (M 'noApp') }

    # 1) copy (the user's data lives in Chrome, not in this folder, so replacing the files is safe)
    $wasThere = Test-Path -LiteralPath (Join-Path $dst 'manifest.json')
    Write-Host (M 'copying')
    New-Item -ItemType Directory -Force -Path $dst | Out-Null
    & robocopy.exe $src $dst /MIR /XF helper-token.js helper-result.js /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw ('robocopy ' + $LASTEXITCODE) }
    Get-ChildItem -LiteralPath $dst -Recurse -File | Unblock-File -ErrorAction SilentlyContinue
    Write-Host ((M 'copied') + ' ' + $dst) -ForegroundColor Green

    # 2) helper (mylauncher:// protocol) from the copied folder, so helper-token.js lands next to the copied index.html
    Write-Host (M 'helper')
    # stderr of a native command must not stop the whole setup (PowerShell 5.1 turns it into an error)
    $ErrorActionPreference = 'Continue'
    $out = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dst 'helper\install.ps1') -Quiet 2>&1
    $helperCode = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($helperCode -ne 0) {
        Write-Host (M 'helperFail') -ForegroundColor Yellow
        Write-Host ($out | Out-String) -ForegroundColor Yellow
    }

    # 3) what to do next
    Write-Host ''
    if ($wasThere) {
        Write-Host (M 'updated') -ForegroundColor Green
        Write-Host ''
        Write-Host (M 'notYet')
    } else {
        Write-Host (M 'next')
    }
    Write-Host (M 'step1')
    Write-Host (M 'step2')
    Write-Host (M 'step2b')
    Write-Host (M 'step3')
    Write-Host ''
    Write-Host (M 'guide')

    if (-not $NoOpen) {
        try { Set-Clipboard -Value $dst } catch { }
        $guide = Join-Path $pkg (M 'guideFile')
        if (Test-Path -LiteralPath $guide) { Start-Process -FilePath $guide }
        Start-Process -FilePath 'explorer.exe' -ArgumentList ('"' + $dst + '"')
        $chrome = Find-Chrome
        if ($chrome) {
            Start-Process -FilePath $chrome -ArgumentList 'chrome://extensions/'
        } else {
            Write-Host ''
            Write-Host (M 'noChrome') -ForegroundColor Yellow
        }
    }
} catch {
    $code = 1
    Write-Host ''
    Write-Host (M 'fail') -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}
if (-not $NoOpen) {
    Write-Host ''
    Read-Host (M 'enter') | Out-Null
}
exit $code
