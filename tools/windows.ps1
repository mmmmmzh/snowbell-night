param([switch]$Verify, [switch]$Frames)
if ($Frames) { $Verify = $true }
$ErrorActionPreference = 'Stop'
if ($PSVersionTable.PSEdition -eq 'Desktop') {
    # npm may hand Windows PowerShell a PowerShell 7 module path.
    foreach ($module in 'Microsoft.PowerShell.Utility','Microsoft.PowerShell.Security','Microsoft.PowerShell.Archive') {
        Import-Module (Join-Path $PSHOME "Modules\$module\$module.psd1")
    }
}
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$version = '1.0.2903.40'
$expected = 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74'
$cache = Join-Path (Get-Location).Path '.tmp\sdk'
$pkg = Join-Path $cache 'webview2.zip'
$out = Join-Path (Get-Location).Path 'dist\Windows'
if ($Verify) { $out = Join-Path (Get-Location).Path '.tmp\verify' }
$sdk = Join-Path $cache 'webview2'
New-Item -ItemType Directory -Force -Path $out,$cache | Out-Null
if (!(Test-Path -LiteralPath $pkg)) {
    $uri = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
    Invoke-WebRequest -Uri $uri -OutFile $pkg -UseBasicParsing
}
if ((Get-FileHash -LiteralPath $pkg -Algorithm SHA256).Hash -ne $expected) { throw 'WebView2 SDK checksum mismatch' }
Expand-Archive -LiteralPath $pkg -DestinationPath $sdk -Force
foreach ($file in 'lib\net462\Microsoft.Web.WebView2.Core.dll','lib\net462\Microsoft.Web.WebView2.WinForms.dll','runtimes\win-x64\native\WebView2Loader.dll') {
    $dll = Join-Path $sdk $file
    if ((Get-AuthenticodeSignature -LiteralPath $dll).Status -ne 'Valid') { throw "Invalid signature on $file" }
    Copy-Item -LiteralPath $dll -Destination $out
}
foreach ($file in 'LICENSE.txt','NOTICE.txt') {
    Copy-Item -LiteralPath (Join-Path $sdk $file) -Destination (Join-Path $out "WebView2-$file")
}
node tools/icon.mjs
if ($LASTEXITCODE -ne 0) { throw 'Icon could not be built' }
$core = Join-Path $out 'Microsoft.Web.WebView2.Core.dll'
$forms = Join-Path $out 'Microsoft.Web.WebView2.WinForms.dll'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$gameName = [string]::Concat([char[]]@(0x5723,0x8BDE,0x5F39,0x73E0,0x591C))
if ($Verify) {
    $hostSource = if ($Frames) { 'tests\WindowsFrames.cs' } else { 'tests\WindowsSmoke.cs' }
    $smoke = Join-Path $out 'Verify.exe'
    & $csc /nologo /codepage:65001 /platform:x64 /target:exe /define:VERIFY /optimize+ /win32icon:.tmp\snowbell.ico /win32manifest:desktop\app.manifest "/out:$smoke" /resource:index.html,Game.html /reference:System.Drawing.dll /reference:System.Windows.Forms.dll "/reference:$core" "/reference:$forms" desktop\Snowbell.cs $hostSource
    if ($LASTEXITCODE -ne 0) { throw 'Could not compile WebView2 integration test' }
    & $smoke
    if ($LASTEXITCODE -ne 0) { throw 'WebView2 integration test failed' }
    return
}
$exe = Join-Path $out ($gameName + '.exe')
& $csc /nologo /codepage:65001 /platform:x64 /target:winexe /optimize+ /win32icon:.tmp\snowbell.ico /win32manifest:desktop\app.manifest "/out:$exe" /resource:index.html,Game.html /reference:System.Drawing.dll /reference:System.Windows.Forms.dll "/reference:$core" "/reference:$forms" desktop\Snowbell.cs
if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed' }
Get-Item -LiteralPath $exe | Select-Object FullName,Length
