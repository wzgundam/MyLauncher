# MyLauncher build-favicon.ps1
# Draws the launcher icon (same shapes as icons/launcher.svg, 64x64 grid) as PNG files:
#   icons/launcher-16.png, -32, -48, -128
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-favicon.ps1
# ASCII only.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path (Split-Path -Parent $PSScriptRoot) 'icons'

function New-RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
    $p = New-Object Drawing.Drawing2D.GraphicsPath
    $d = $r * 2
    $p.AddArc($x, $y, $d, $d, 180, 90)
    $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
    $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
    $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
    $p.CloseFigure()
    return $p
}

function Write-Icon([int]$size) {
    # draw 8x bigger, then shrink: clean edges even at 16px
    $big = $size * 8
    $s = $big / 64.0
    $bmp = New-Object Drawing.Bitmap $big, $big, ([Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([Drawing.Color]::Transparent)

    $bg = New-RoundRect 0 0 $big $big (14 * $s)
    $brush = New-Object Drawing.Drawing2D.LinearGradientBrush (New-Object Drawing.PointF 0, 0), (New-Object Drawing.PointF $big, $big), ([Drawing.ColorTranslator]::FromHtml('#14B8A6')), ([Drawing.ColorTranslator]::FromHtml('#0F766E'))
    $g.FillPath($brush, $bg)

    $white = New-Object Drawing.SolidBrush ([Drawing.Color]::White)
    $orange = New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml('#FB923C'))
    $soft = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(191, 255, 255, 255))
    $tiles = @(
        @(11, 11, $white), @(35, 11, $orange),
        @(11, 35, $white), @(35, 35, $soft)
    )
    foreach ($t in $tiles) {
        $g.FillPath($t[2], (New-RoundRect ($t[0] * $s) ($t[1] * $s) (18 * $s) (18 * $s) (5 * $s)))
    }
    $g.Dispose()

    $out = New-Object Drawing.Bitmap $size, $size, ([Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g2 = [Drawing.Graphics]::FromImage($out)
    $g2.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g2.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g2.CompositingQuality = [Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g2.Clear([Drawing.Color]::Transparent)
    $g2.DrawImage($bmp, 0, 0, $size, $size)
    $g2.Dispose()
    $bmp.Dispose()

    $file = Join-Path $outDir ('launcher-' + $size + '.png')
    $out.Save($file, [Drawing.Imaging.ImageFormat]::Png)
    $out.Dispose()
    Write-Host $file
}

foreach ($n in 16, 32, 48, 128) { Write-Icon $n }
