# Assemble two portable archives without developer caches or local save data.
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -eq 'Desktop') {
    Import-Module (Join-Path $PSHOME "Modules\Microsoft.PowerShell.Utility\Microsoft.PowerShell.Utility.psd1")
}
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Get-Location).Path
$dist = Join-Path $root 'dist'
$name = [string]::Concat([char[]]@(0x5723,0x8BDE,0x5F39,0x73E0,0x591C))
$play = [string]::Concat([char[]]@(0x6E38,0x620F,0x5305))
$source = [string]::Concat([char[]]@(0x6E90,0x7801))
$guide = [string]::Concat([char[]]@(0x6E38,0x73A9,0x6307,0x5357)) + '.txt'
$plain = Get-Content -LiteralPath 'tools\play-guide.txt' -Encoding UTF8 -Raw
[IO.File]::WriteAllText((Join-Path $dist $guide),($plain -replace "`r?`n", "`r`n"),[Text.UTF8Encoding]::new($true))
function New-SnowbellArchive {
    param([string]$Base, [string]$Title, [string[]]$Items)
    $destination = Join-Path $dist ($Title + '.zip')
    $selected = foreach ($path in $Items) {
        $item = Get-Item -LiteralPath (Join-Path $Base $path) -Force
        if ($item.PSIsContainer) {
            Get-ChildItem -LiteralPath $item.FullName -File -Recurse -Force
        } else { $item }
    }
    $stream = [IO.File]::Open($destination, [IO.FileMode]::Create)
    $archive = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$false,[Text.Encoding]::UTF8)
    try {
        foreach ($file in $selected) {
            $local = $file.FullName.Substring($Base.Length + 1).Replace('\','/')
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$local,[IO.Compression.CompressionLevel]::Optimal) | Out-Null
        }
    } finally {
        $archive.Dispose()
        $stream.Dispose()
    }
    $check = [IO.Compression.ZipFile]::OpenRead($destination)
    try {
        if ($selected.Count -ne $check.Entries.Count) { throw "Entry count mismatch in $Title" }
        foreach ($file in $selected) {
            $local = $file.FullName.Substring($Base.Length + 1).Replace('\','/')
            $entry = $check.GetEntry($local)
            if (!$entry -or $entry.Length -ne $file.Length) { throw "Missing or incomplete $local" }
            $verify = $entry.Open()
            try {
                $contentHash = (Get-FileHash -InputStream $verify -Algorithm SHA256).Hash
                if ($contentHash -ne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) { throw "Mismatch in $local" }
            } finally { $verify.Dispose() }
        }
        Write-Output ("Verified {0} files in {1}" -f $selected.Count,$destination)
    } finally { $check.Dispose() }
}
Copy-Item -LiteralPath 'LICENSE' -Destination (Join-Path $dist 'LICENSE.txt')
$playerFiles = @(($name + '.html'),$guide,'LICENSE.txt',('Windows\' + $name + '.exe'),'Windows\Microsoft.Web.WebView2.Core.dll','Windows\Microsoft.Web.WebView2.WinForms.dll','Windows\WebView2Loader.dll','Windows\WebView2-LICENSE.txt','Windows\WebView2-NOTICE.txt')
New-SnowbellArchive -Base $dist -Title ($name + '-' + $play) -Items $playerFiles
$projectFiles = @('src','tools','tests','desktop','art','assets','index.html','README.md','LICENSE','.nojekyll','.gitignore','.prettierrc.json','package.json','package-lock.json')
# Include the reproducible edit, voice takes and timing cues. Keep intermediate
# video frames, local render caches, model weights and Python bytecode out.
if (Test-Path -LiteralPath 'promo/README.md') {
    $projectFiles += Get-ChildItem -LiteralPath 'promo' -File | Where-Object {
        $_.Extension -in @('.mjs','.py','.json','.md','.txt')
    } | ForEach-Object { 'promo/' + $_.Name }
    $projectFiles += 'promo/takes'
}
New-SnowbellArchive -Base $root -Title ($name + '-' + $source) -Items $projectFiles
