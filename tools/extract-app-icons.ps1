# MyLauncher: extract app icons from this PC into icons/app-<id>.png (128px PNG).
# ASCII only (Windows PowerShell 5.1 reads BOM-less files as the ANSI code page).
# Usage: powershell -ExecutionPolicy Bypass -File tools\extract-app-icons.ps1 -List <list.json> -OutDir <icons folder>
# list.json: [ { "id": "excel", "exe": "C:\\...\\EXCEL.EXE" } | { "id": "teams", "appx": "MSTeams" }, ... ]
# Prints one line per item: id<TAB>ok|missing|fail
param([string]$List, [string]$OutDir)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -Namespace MyLauncherTools -Name Ico -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)]
public static extern uint PrivateExtractIcons(string file, int index, int cx, int cy, IntPtr[] icons, uint[] ids, uint count, uint flags);
[DllImport("user32.dll")]
public static extern bool DestroyIcon(IntPtr icon);
'@

$Size = 128

function Save-Png($bmp, [string]$file) {
    # Trim the transparent border so every logo fills the tile the same way, then scale to 128px
    $minX = $bmp.Width; $minY = $bmp.Height; $maxX = -1; $maxY = -1
    for ($y = 0; $y -lt $bmp.Height; $y += 1) {
        for ($x = 0; $x -lt $bmp.Width; $x += 1) {
            if ($bmp.GetPixel($x, $y).A -gt 16) {
                if ($x -lt $minX) { $minX = $x }; if ($x -gt $maxX) { $maxX = $x }
                if ($y -lt $minY) { $minY = $y }; if ($y -gt $maxY) { $maxY = $y }
            }
        }
    }
    if ($maxX -lt 0) { return $false }
    $w = $maxX - $minX + 1; $h = $maxY - $minY + 1
    $side = [Math]::Max($w, $h)
    $dst = New-Object Drawing.Bitmap($Size, $Size, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [Drawing.Graphics]::FromImage($dst)
    $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $scale = $Size / $side
    $dw = $w * $scale; $dh = $h * $scale
    $g.DrawImage($bmp, (New-Object Drawing.RectangleF((($Size - $dw) / 2), (($Size - $dh) / 2), $dw, $dh)), (New-Object Drawing.RectangleF($minX, $minY, $w, $h)), [Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()
    $dst.Save($file, [Drawing.Imaging.ImageFormat]::Png)
    $dst.Dispose()
    return $true
}

function Get-ExeBitmap([string]$path, [int]$index) {
    foreach ($sz in 256, 128, 96, 64, 48, 32) {
        $h = New-Object IntPtr[] 1
        $ids = New-Object uint32[] 1
        $n = [MyLauncherTools.Ico]::PrivateExtractIcons($path, $index, $sz, $sz, $h, $ids, 1, 0)
        if ($n -ge 1 -and $n -ne [uint32]::MaxValue -and $h[0] -ne [IntPtr]::Zero) {
            $bmp = ([Drawing.Icon]::FromHandle($h[0])).ToBitmap()
            [void][MyLauncherTools.Ico]::DestroyIcon($h[0])
            return $bmp
        }
    }
    return $null
}

function Get-AppxLogoFile([string]$name) {
    $pkg = Get-AppxPackage -Name $name | Select-Object -First 1
    if (-not $pkg) { return $null }
    $dir = $pkg.InstallLocation
    $manifest = Join-Path $dir 'AppxManifest.xml'
    if (-not (Test-Path -LiteralPath $manifest)) { return $null }
    [xml]$xml = Get-Content -LiteralPath $manifest -Raw
    $logo = $null
    foreach ($app in @($xml.Package.Applications.Application)) {
        foreach ($ve in @($app.ChildNodes)) {
            if ($ve.LocalName -eq 'VisualElements' -and $ve.Square44x44Logo) { $logo = [string]$ve.Square44x44Logo; break }
        }
        if ($logo) { break }
    }
    if (-not $logo) { return $null }
    $rel = $logo -replace '/', '\'
    $folder = Join-Path $dir (Split-Path $rel -Parent)
    $base = [IO.Path]::GetFileNameWithoutExtension($rel)
    if (-not (Test-Path -LiteralPath $folder)) { return $null }
    # Prefer the biggest "targetsize-N_altform-unplated" (no colored plate), then any targetsize-N, then scale-N
    $best = $null; $bestScore = -1
    foreach ($f in Get-ChildItem -LiteralPath $folder -Filter ($base + '*.png')) {
        $n = $f.Name.ToLower()
        if ($n -match 'contrast|lightunplated') { continue }
        $score = 0
        if ($n -match 'targetsize-(\d+)') { $score = [int]$Matches[1] * 10 }
        elseif ($n -match 'scale-(\d+)') { $score = [int]$Matches[1] }
        if ($n -match 'altform-unplated') { $score += 5 }
        if ($score -gt $bestScore) { $best = $f.FullName; $bestScore = $score }
    }
    return $best
}

$items = Get-Content -LiteralPath $List -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($it in $items) {
    $id = [string]$it.id
    if ($id -notmatch '^[a-z0-9-]{1,40}$') { "{0}`tfail" -f $id; continue }
    $out = Join-Path $OutDir ('app-' + $id + '.png')
    try {
        $bmp = $null
        if ($it.exe) {
            $p = [Environment]::ExpandEnvironmentVariables([string]$it.exe)
            if (-not (Test-Path -LiteralPath $p)) { "{0}`tmissing" -f $id; continue }
            $idx = 0; if ($it.index) { $idx = [int]$it.index }
            $bmp = Get-ExeBitmap $p $idx
        } elseif ($it.appx) {
            $f = Get-AppxLogoFile ([string]$it.appx)
            if (-not $f) { "{0}`tmissing" -f $id; continue }
            $bmp = New-Object Drawing.Bitmap($f)
        }
        if ($bmp -and (Save-Png $bmp $out)) { "{0}`tok" -f $id } else { "{0}`tfail" -f $id }
        if ($bmp) { $bmp.Dispose() }
    } catch { "{0}`tfail {1}" -f $id, $_.Exception.Message }
}
