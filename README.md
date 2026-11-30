# ARCES

**Analysis of Regional Change in Earth Systems**

Use the live ARCES explorer to see temperature trends at 398 selected Ontario grid centres from 1995 to 2024. The C++20 CLI extracts temperatures from NASA MERRA-2 and calculates annual means and trends.

**[Live explorer](https://ripliquid.github.io/ARCES/)** ·
[Case study](https://ripliquid.github.io/ARCES/explorer/case-study.html) ·
[Latest release](https://github.com/RipLiquid/ARCES/releases/latest)

Download the [latest stable build](https://github.com/RipLiquid/ARCES/releases/latest) to run ARCES on Windows. The `main` branch contains the **0.5.0-dev** source for local builds.

## Features

- Point and regional NetCDF extraction with missing-data and coordinate checks.
- Calendar-day-weighted annual means and OLS trends with approximate HAC intervals.
- CSV, JSON, GeoJSON, SVG and offline HTML reports.
- Interactive temperature playback, trend/coverage layers, cell charts and downloads.
- Offline map assets, optional OLED mode and a Windows GitHub release checker.

The Ontario example contains 360 monthly records and 30 complete years per centre.
Results describe grid locations—not weather stations, forecasts or an Ontario-wide
average. Per-cell intervals are approximate and not adjusted for multiple comparisons.

## Build on Windows

Requires Visual Studio 2022 C++ Build Tools/Windows SDK, CMake 3.24+, Git and vcpkg.

```powershell
git clone https://github.com/RipLiquid/ARCES.git
cd ARCES
$env:VCPKG_ROOT = "C:\path\to\vcpkg"
$revision = (Get-Content .\vcpkg-commit.txt -Raw).Trim()
git -C "$env:VCPKG_ROOT" checkout --detach $revision
& "$env:VCPKG_ROOT\bootstrap-vcpkg.bat" -disableMetrics
.\scripts\build.ps1 -Configuration Release
```

## Try it

From the repository root, choose a workflow.

### Synthetic demo

Run the included demo without downloading NASA data.

```powershell
.\scripts\demo.ps1
```

### Analyze local MERRA-2 files

After building the CLI, put monthly files in `data/raw` and use a new output directory for each run. The CLI reads the specified folder directly.

```powershell
.\build\windows-static\Release\arces.exe analyze "data/raw" 43.65 -79.38 --start 1995-01 --end 2024-12 --output "results/toronto-run"
```

### Local explorer

Open the bundled explorer with its offline assets.

```powershell
Start-Process .\explorer\index.html
```

## Documentation

| Topic | Guide |
| --- | --- |
| Regional analysis and Ontario boundaries | [Regional guide](docs/REGIONAL.md) |
| Explorer controls and offline use | [Explorer guide](docs/EXPLORER.md) |
| Statistics and validation | [Methods](docs/METHODS.md) · [Validation](docs/VALIDATION.md) |
| Preserved real-data results | [Ontario example](examples/ontario-1995-2024/README.md) |
| GitHub API update checker | [Integration](docs/GITHUB_INTEGRATION.md) |
| Publishing and hosting limitations | [Deployment](docs/DEPLOYMENT.md) · [Security review](docs/SECURITY_REVIEW.md) |

GitHub Actions tests the native CLI in Debug and Release. A separate workflow
validates and publishes the website from `main`. GitHub Pages provides HTTPS but
does not apply the custom response headers intended for other static hosts.

## Data and license

Temperature data: NASA GMAO / Pawson (2015),
[MERRA-2 M2TMNXSLV v5.12.4](https://doi.org/10.5067/AP1B0BA5PD2K).
Boundary attribution and terms: [Statistics Canada / geoBoundaries](data/boundaries/README.md).
Leaflet is BSD-2-Clause; Natural Earth basemap data are public domain.

Code: [MIT License](LICENSE). Dependencies and data retain their own licenses.
Inspired by the [NASA Space Apps challenge](https://www.spaceappschallenge.org/2026/challenges/earth-system-trend-detective/);
ARCES is independent and not affiliated with NASA.

Support: [GitHub Issues](https://github.com/RipLiquid/ARCES/issues).
