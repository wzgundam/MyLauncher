# MyLauncher open-handler.ps1
# Called by the mylauncher:// protocol. ASCII only (Windows PowerShell 5.1 reads BOM-less files as Shift_JIS).
# URL form: mylauncher://<action>/<token 32 hex>/<base64url data>
param([string]$Uri)

$ErrorActionPreference = 'Stop'

function J([int[]]$codes) { -join ($codes | ForEach-Object { [char]$_ }) }

$base = Join-Path $env:LOCALAPPDATA 'MyLauncher'
try {
    $token  = ([IO.File]::ReadAllText((Join-Path $base 'token.txt'))).Trim()
    # one app folder per line (the working copy and the installed copy can both use the helper)
    $appDirs = @([IO.File]::ReadAllLines((Join-Path $base 'appdir.txt')) | ForEach-Object { $_.Trim() } | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Container) })
} catch { exit 1 }

if (-not $Uri) { exit 1 }
$Uri = $Uri.Trim()
if ($Uri -notmatch '^mylauncher://([a-z]+)/([0-9a-fA-F]{32})/([A-Za-z0-9_-]*)/?$') { exit 1 }
$action = $Matches[1]
$tok    = $Matches[2].ToLower()
$data   = $Matches[3]

# Wrong token: do nothing.
if ($tok -cne $token) { exit 1 }

function ConvertFrom-B64Url([string]$s) {
    $s = $s.Replace('-', '+').Replace('_', '/')
    switch ($s.Length % 4) { 2 { $s += '==' } 3 { $s += '=' } }
    [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($s))
}
function ConvertTo-B64([string]$s) {
    if (-not $s) { return '' }
    [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($s))
}
function Write-Result([string]$id, [string[]]$paths) {
    $items = @($paths | ForEach-Object { '"' + (ConvertTo-B64 $_) + '"' })
    $json = '{"id":"' + $id + '","ok":true,"paths":[' + ($items -join ',') + ']}'
    $text = 'window.LAUNCHER_HELPER_RESULT = ' + $json + ';'
    foreach ($d in $appDirs) {
        try { [IO.File]::WriteAllText((Join-Path $d 'helper-result.js'), $text, (New-Object Text.UTF8Encoding $false)) } catch { }
    }
}
function Test-LocalPath([string]$p) {
    # WebDAV (\\host@SSL\..., \\host@8080\..., DavWWWRoot) goes out over HTTP to the internet: refuse it
    if ($p -match '^\\\\[^\\]*@' -or $p -match '\\DavWWWRoot(\\|$)') { return $false }
    return ($p -match '^[A-Za-z]:\\' -or $p -match '^\\\\[^\\]+\\[^\\]+')
}

try { $decoded = ConvertFrom-B64Url $data } catch { exit 1 }

switch ($action) {

    'open' {
        $path = $decoded
        if (-not (Test-LocalPath $path)) { exit 1 }
        if (-not (Test-Path -LiteralPath $path)) {
            Add-Type -AssemblyName System.Windows.Forms
            $msg = (J 0x898B,0x3064,0x304B,0x308A,0x307E,0x305B,0x3093,0x3067,0x3057,0x305F,0x003A) + "`r`n" + $path
            [void][Windows.Forms.MessageBox]::Show($msg, (J 0x30DE,0x30A4,0x30E9,0x30F3,0x30C1,0x30E3,0x30FC))
            exit 1
        }
        if (Test-Path -LiteralPath $path -PathType Container) {
            Invoke-Item -LiteralPath $path
        } else {
            # start files in their own folder (a .bat with relative paths would otherwise run in the wrong place)
            $dir = Split-Path -Parent $path
            try { Start-Process -FilePath $path -WorkingDirectory $dir } catch { Invoke-Item -LiteralPath $path }
        }
    }

    'pick' {
        $req = $decoded | ConvertFrom-Json
        $id = [string]$req.id
        if ($id -notmatch '^[A-Za-z0-9]{1,40}$') { exit 1 }
        Add-Type -AssemblyName System.Windows.Forms
        [Windows.Forms.Application]::EnableVisualStyles()
        $owner = New-Object Windows.Forms.Form
        $owner.TopMost = $true
        $owner.ShowInTaskbar = $false
        $owner.StartPosition = 'CenterScreen'
        $owner.Size = New-Object Drawing.Size(1, 1)
        $owner.Opacity = 0
        $owner.Show()
        $owner.Activate()
        $result = @()
        if ($req.mode -eq 'folder') {
            $dlg = New-Object Windows.Forms.FolderBrowserDialog
            $dlg.Description = (J 0x30D5,0x30A9,0x30EB,0x30C0,0x3092,0x9078,0x629E)
            $dlg.ShowNewFolderButton = $false
            if ($dlg.ShowDialog($owner) -eq 'OK') { $result = @($dlg.SelectedPath) }
        } else {
            $dlg = New-Object Windows.Forms.OpenFileDialog
            $dlg.Title = (J 0x30D5,0x30A1,0x30A4,0x30EB,0x3092,0x9078,0x629E)
            $dlg.Multiselect = $true
            $dlg.CheckFileExists = $true
            if ($dlg.ShowDialog($owner) -eq 'OK') { $result = @($dlg.FileNames) }
        }
        $owner.Close()
        Write-Result $id $result
    }

    'find' {
        $req = $decoded | ConvertFrom-Json
        $id = [string]$req.id
        if ($id -notmatch '^[A-Za-z0-9]{1,40}$') { exit 1 }
        $names = @($req.names | ForEach-Object { [string]$_ })

        # 1) items selected in Explorer, 2) folders open in Explorer, 3) Desktop
        $selected = New-Object System.Collections.ArrayList
        $folders  = New-Object System.Collections.ArrayList
        try {
            $shell = New-Object -ComObject Shell.Application
            foreach ($w in @($shell.Windows())) {
                try {
                    if ($w.FullName -notmatch 'explorer\.exe$') { continue }
                    $doc = $w.Document
                    foreach ($it in @($doc.SelectedItems())) { if ($it.Path) { [void]$selected.Add([string]$it.Path) } }
                    $fp = [string]$doc.Folder.Self.Path
                    if ($fp -and (Test-LocalPath $fp)) { [void]$folders.Add($fp) }
                } catch { }
            }
        } catch { }
        $desktop = [Environment]::GetFolderPath('Desktop')
        if ($desktop) { [void]$folders.Add($desktop) }

        $found = @()
        foreach ($n in $names) {
            $hit = ''
            if ($n -and $n.IndexOfAny([IO.Path]::GetInvalidFileNameChars()) -lt 0) {
                foreach ($s in $selected) {
                    if ((Split-Path -Leaf $s) -ieq $n -and (Test-Path -LiteralPath $s)) { $hit = $s; break }
                }
                if (-not $hit) {
                    foreach ($f in $folders) {
                        $cand = Join-Path $f $n
                        if (Test-Path -LiteralPath $cand) { $hit = $cand; break }
                    }
                }
            }
            if ($hit -and (Test-Path -LiteralPath $hit -PathType Container) -and -not $hit.EndsWith('\')) { $hit = $hit + '\' }
            $found += ,$hit
        }
        Write-Result $id $found
    }

    'exists' {
        # Check whether local paths still exist. Answer per path: '1' found, '0' missing, '' not checked.
        $req = $decoded | ConvertFrom-Json
        $id = [string]$req.id
        if ($id -notmatch '^[A-Za-z0-9]{1,40}$') { exit 1 }
        $out = @()
        foreach ($p in @($req.paths | Select-Object -First 40 | ForEach-Object { [string]$_ })) {
            $r = ''
            if (Test-LocalPath $p) {
                try { if (Test-Path -LiteralPath $p) { $r = '1' } else { $r = '0' } } catch { $r = '' }
            }
            $out += ,$r
        }
        Write-Result $id $out
    }

    'icon' {
        # Extract the icon of an app (.exe / .lnk / .ico / .dll) or the associated icon of a file, as a 96px PNG data URL.
        $req = $decoded | ConvertFrom-Json
        $id = [string]$req.id
        if ($id -notmatch '^[A-Za-z0-9]{1,40}$') { exit 1 }
        $path = [string]$req.path
        $out = ''
        if ((Test-LocalPath $path) -and (Test-Path -LiteralPath $path)) {
            try {
                Add-Type -AssemblyName System.Drawing
                $src = $path.TrimEnd('\')
                $idx = 0
                if ($src -match '\.lnk$') {
                    $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut($src)
                    $loc = [string]$lnk.IconLocation
                    $iconFile = ''
                    if ($loc -match '^(.+),(-?\d+)$') { $iconFile = [Environment]::ExpandEnvironmentVariables($Matches[1]); $idx = [int]$Matches[2] }
                    if ($iconFile -and (Test-Path -LiteralPath $iconFile)) { $src = $iconFile }
                    elseif ($lnk.TargetPath -and (Test-Path -LiteralPath $lnk.TargetPath)) { $src = [string]$lnk.TargetPath; $idx = 0 }
                }
                $bmp = $null
                if ($src -match '\.(exe|dll|ico)$') {
                    Add-Type -Namespace MyLauncher -Name Ico -MemberDefinition @'
[DllImport("user32.dll", CharSet = CharSet.Unicode)]
public static extern uint PrivateExtractIcons(string file, int index, int cx, int cy, IntPtr[] icons, uint[] ids, uint count, uint flags);
[DllImport("user32.dll")]
public static extern bool DestroyIcon(IntPtr icon);
'@
                    foreach ($sz in 256, 128, 96, 64, 48) {
                        $h = New-Object IntPtr[] 1
                        $ids = New-Object uint32[] 1
                        $n = [MyLauncher.Ico]::PrivateExtractIcons($src, $idx, $sz, $sz, $h, $ids, 1, 0)
                        if ($n -ge 1 -and $n -ne [uint32]::MaxValue -and $h[0] -ne [IntPtr]::Zero) {
                            $bmp = ([Drawing.Icon]::FromHandle($h[0])).ToBitmap()
                            [void][MyLauncher.Ico]::DestroyIcon($h[0])
                            break
                        }
                    }
                }
                if (-not $bmp) {
                    $ic = [Drawing.Icon]::ExtractAssociatedIcon($src)
                    if ($ic) { $bmp = $ic.ToBitmap() }
                }
                if ($bmp) {
                    $size = 96
                    $dst = New-Object Drawing.Bitmap($size, $size, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
                    $g = [Drawing.Graphics]::FromImage($dst)
                    $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                    $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
                    $g.DrawImage($bmp, 0, 0, $size, $size)
                    $g.Dispose()
                    $ms = New-Object IO.MemoryStream
                    $dst.Save($ms, [Drawing.Imaging.ImageFormat]::Png)
                    $out = 'data:image/png;base64,' + [Convert]::ToBase64String($ms.ToArray())
                }
            } catch { $out = '' }
        }
        Write-Result $id @($out)
    }

    default { exit 1 }
}
