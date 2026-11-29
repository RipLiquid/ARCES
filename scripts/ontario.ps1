param(
    [Parameter(Mandatory = $true)][string]$InputDirectory,
    [string]$OutputDirectory,
    [ValidateSet('Debug', 'Release')][string]$Configuration = 'Release',
    [switch]$SkipBuild
)
$ErrorActionPreference = 'Stop'
# Resolve user paths against the caller's directory before moving to the project.
$inputPath = (Resolve-Path -LiteralPath $InputDirectory -ErrorAction Stop).Path
if (-not (Test-Path -LiteralPath $inputPath -PathType Container)) {
    throw 'InputDirectory must contain the intended monthly NetCDF files.'
}
$projectRoot = Split-Path $PSScriptRoot -Parent
if ($OutputDirectory) {
    $outputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
} else {
    $runId = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $outputPath = Join-Path $projectRoot "results/ontario-1995-2024-$runId"
}
if (Test-Path -LiteralPath $outputPath) { throw "Output directory already exists: $outputPath" }
if (-not $SkipBuild) { & (Join-Path $PSScriptRoot 'build.ps1') -Configuration $Configuration }
$program = Join-Path $projectRoot "build/windows-static/$Configuration/arces.exe"
if (-not (Test-Path -LiteralPath $program -PathType Leaf)) {
    throw 'Build the selected configuration first or run without -SkipBuild.'
}
$boundary = Join-Path $projectRoot 'data/boundaries/ontario.geojson'
& $program region $inputPath --boundary $boundary --start 1995-01 --end 2024-12 --output $outputPath
if ($LASTEXITCODE -ne 0) { throw 'Ontario analysis failed.' }
Write-Host "Open the report: $(Join-Path $outputPath 'report.html')"
