[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string] $Profile,
    [string] $SdkRoot = 'C:\tizen-studio'
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$tizen = Join-Path $SdkRoot 'tools\ide\bin\tizen.bat'
if (-not (Test-Path -LiteralPath $tizen -PathType Leaf)) {
    throw "Tizen Web CLI was not found at $tizen. Install Web CLI or set -SdkRoot."
}

$temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$stage = Join-Path $temp ('BlackSeaRush-' + [Guid]::NewGuid().ToString('N'))
$payload = Join-Path $stage 'BlackSeaRush'
$dist = Join-Path $repo 'dist\tizen'
$target = Join-Path $dist 'BlackSeaRush.wgt'
try {
    & node (Join-Path $PSScriptRoot 'build.cjs') $payload
    if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }
    & $tizen package -t wgt -s $Profile -- $payload
    if ($LASTEXITCODE -ne 0) { throw "Tizen packaging failed for profile '$Profile'." }
    $widgets = @(Get-ChildItem -LiteralPath $payload -Filter '*.wgt' -File)
    if ($widgets.Count -ne 1) { throw 'Tizen CLI did not produce exactly one widget.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($widgets[0].FullName)
    try {
        foreach ($entry in @('config.xml', 'index.html', 'author-signature.xml', 'signature1.xml')) {
            if ($null -eq $zip.GetEntry($entry)) { throw "Packaged widget is missing $entry." }
        }
    } finally { $zip.Dispose() }
    [IO.Directory]::CreateDirectory($dist) | Out-Null
    Copy-Item -LiteralPath $widgets[0].FullName -Destination $target -Force
    Write-Output "Signed widget: $target"
} finally {
    if (Test-Path -LiteralPath $stage -PathType Container) {
        $resolvedStage = (Resolve-Path -LiteralPath $stage).Path
        $resolvedTemp = (Resolve-Path -LiteralPath $temp).Path.TrimEnd('\')
        if ((Split-Path -Parent $resolvedStage).TrimEnd('\') -eq $resolvedTemp -and
            (Split-Path -Leaf $resolvedStage) -match '^BlackSeaRush-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolvedStage -Recurse -Force
        }
    }
}
