$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$stage = Join-Path $tempRoot ('BlackSeaRush-wgt-' + [Guid]::NewGuid().ToString('N'))
$payload = Join-Path $stage 'payload'
$archive = Join-Path $stage 'payload.wgt'

try {
    & node (Join-Path $PSScriptRoot 'build.cjs') $payload
    if ($LASTEXITCODE -ne 0) { throw 'Production build failed.' }

    [xml] $manifest = Get-Content -Raw -LiteralPath (Join-Path $payload 'config.xml')
    $version = $manifest.DocumentElement.GetAttribute('version')
    if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid widget version.' }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory($payload, $archive)
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        foreach ($entry in @('config.xml', 'index.html', 'icon.png', 'js/game.js', 'js/textures.js')) {
            if ($null -eq $zip.GetEntry($entry)) { throw "Packaged widget is missing $entry." }
        }
    } finally { $zip.Dispose() }

    $dist = Join-Path $repo 'dist\tizen'
    [IO.Directory]::CreateDirectory($dist) | Out-Null
    $widgetTarget = Join-Path $dist "BlackSeaRush-v$version.wgt"
    $zipTarget = Join-Path $dist "BlackSeaRush-v$version.zip"
    Copy-Item -LiteralPath $archive -Destination $widgetTarget -Force
    Copy-Item -LiteralPath $archive -Destination $zipTarget -Force
    foreach ($target in @($widgetTarget, $zipTarget)) {
        $hash = (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
        Set-Content -LiteralPath "$target.sha256" -Encoding ASCII -Value "$hash  $(Split-Path -Leaf $target)"
    }
    Write-Output "Widget for Apps2Samsung signing: $widgetTarget"
    Write-Output "Offline browser package: $zipTarget"
} finally {
    if (Test-Path -LiteralPath $stage -PathType Container) {
        $resolvedStage = (Resolve-Path -LiteralPath $stage).Path
        $resolvedTemp = (Resolve-Path -LiteralPath $tempRoot).Path.TrimEnd('\')
        if ((Split-Path -Parent $resolvedStage).TrimEnd('\') -eq $resolvedTemp -and
            (Split-Path -Leaf $resolvedStage) -match '^BlackSeaRush-wgt-[a-f0-9]{32}$') {
            Remove-Item -LiteralPath $resolvedStage -Recurse -Force
        }
    }
}
