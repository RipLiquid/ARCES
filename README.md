# ARCES

**Analysis of Regional Change in Earth Systems**

Use the live ARCES explorer to see annual temperatures, anomalies, and trends at 398 selected Ontario grid centres from 1995 to 2024. The C++20 CLI extracts temperatures from NASA MERRA-2 and calculates annual means and trends.

**[Live explorer](https://ripliquid.github.io/ARCES/)** ·
[Case study](https://ripliquid.github.io/ARCES/explorer/case-study.html) ·
[Latest release](https://github.com/RipLiquid/ARCES/releases/latest)

Download the Windows x64 ZIP from the [latest release](https://github.com/RipLiquid/ARCES/releases/latest), extract it, and run `.\arces.exe --help` in PowerShell. Use the [Windows build instructions](#build-on-windows) to compile from source.

## Features

- Extract point and regional temperatures from NetCDF and estimate annual means and trends. See [Methods](docs/METHODS.md) for weighting and uncertainty.
- Export results as CSV, JSON, GeoJSON, SVG, or offline HTML.
- Explore temperature playback, coverage, trends, and cell charts. See the [explorer guide](docs/EXPLORER.md) and [deployment guide](docs/DEPLOYMENT.md).

The Ontario example includes 360 months and 30 complete years per centre. Estimates describe grid cells. Per-cell intervals are approximate and use no multiple-comparison adjustment.

## Research workflow

Explore [Canada](explorer/canada.html) for annual temperature, precipitation, humidity and wind comparisons across all 13 provinces and territories. [Methods and citations](docs/CANADA.md). Use [Canada Regions](explorer/canada-regions.html) to compare custom geographic rectangles across four variables with reproducible area-weighted exports.

Open [Regions](explorer/regions.html) to draw study areas and compare area-weighted temperature trends. See [Regional research methods](docs/REGION_RESEARCH.md).

Use [Compare](https://ripliquid.github.io/ARCES/explorer/compare.html) to select
two grid centres and split years into earlier and later periods. Save the
share link, paired CSV, and analysis JSON to reproduce your selections and
results. Use [Seasons](docs/SEASONAL.md) for 1991–2020 normals and anomalies,
[Stations](docs/STATION_VALIDATION.md) for Canadian station benchmarks, and
[Heat Extremes](docs/HEAT.md) for threshold counts and spells.

## Build on Windows

Requires Visual Studio 2022 C++ Build Tools/Windows SDK, CMake 3.24+, Git and vcpkg.

For a stable build, check out the tag shown on the release page immediately after `cd ARCES`, before setting up vcpkg.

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
| Seasonal baselines | [Seasonal guide](docs/SEASONAL.md) |
| Canadian station validation | [Station benchmark](docs/STATION_VALIDATION.md) |
| Heat counts and spells | [Heat Extremes guide](docs/HEAT.md) |
| ArcGIS Pro toolbox and time playback | [ArcGIS Pro guide](docs/ARCGIS_PRO.md) |
| Statistics and validation | [Methods](docs/METHODS.md) · [Validation](docs/VALIDATION.md) |
| Preserved real-data results | [Ontario example](examples/ontario-1995-2024/README.md) |
| GitHub API update checker | [Integration](docs/GITHUB_INTEGRATION.md) |
| Publishing and hosting limitations | [Deployment](docs/DEPLOYMENT.md) · [Security review](docs/SECURITY_REVIEW.md) |

GitHub Actions tests the native CLI in Debug and Release and runs the researcher browser workflow. A separate workflow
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
