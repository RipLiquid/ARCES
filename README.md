# ARCES

**Analysis of Regional Change in Earth Systems**

A C++20 climate-analysis tool with an interactive web explorer. Extract NASA
MERRA-2 temperatures, calculate annual means and trends, and explore Ontario's
1995–2024 record across 398 selected grid centres.

**[Live explorer](https://ripliquid.github.io/ARCES/)** ·
[Case study](https://ripliquid.github.io/ARCES/explorer/case-study.html) ·
[Latest release](https://github.com/RipLiquid/ARCES/releases/latest)

Stable release: **v0.4.0**. Development branch: **0.5.0-dev**.

## Features

- Extract point and regional temperatures from NetCDF and estimate annual means and trends. See [Methods](docs/METHODS.md) for weighting and uncertainty.
- Export results as CSV, JSON, GeoJSON, SVG, or offline HTML.
- Explore temperature playback, coverage, trends, and cell charts. See the [explorer guide](docs/EXPLORER.md) and [deployment guide](docs/DEPLOYMENT.md).

The Ontario example includes 360 months and 30 complete years per centre. Estimates describe grid cells. Per-cell intervals are approximate and use no multiple-comparison adjustment.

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

```powershell
# Synthetic demo; no NASA download needed
.\scripts\demo.ps1

# Analyze your monthly files
.\build\windows-static\Release\arces.exe analyze "data/raw" 43.65 -79.38 --start 1995-01 --end 2024-12 --output "results/toronto-run"

# Open the bundled explorer locally
Start-Process .\explorer\index.html
```

Use a new output directory for each analysis. Raw NASA files are not included;
directory discovery is nonrecursive. The synthetic demo is not observed climate data.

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
