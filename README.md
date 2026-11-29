# ARCES

**Analysis of Regional Change in Earth Systems**

A C++20 tool for extracting NASA MERRA-2 temperature records, building monthly and
annual time series, and mapping environmental trends at selected grid locations
or across a region. The browser-based Climate Explorer presents the preserved
Ontario results with interactive maps, annual playback and a case study.

**[Open the live explorer](https://ripliquid.github.io/ARCES/)** ·
[Read the interactive case study](https://ripliquid.github.io/ARCES/explorer/case-study.html)

Latest stable release: **v0.4.0**. The `main` branch is **0.5.0-dev**, including the
live Climate Explorer and GitHub release checker. The website is deployed from
`main`; its publication is separate from a tagged CLI release.

Inspired by the [NASA Space Apps Earth System Trend Detective challenge](https://www.spaceappschallenge.org/2026/challenges/earth-system-trend-detective/).
ARCES is an independent project, not affiliated with or endorsed by NASA.

## What works now

The C++ analysis pipeline supports monthly NetCDF data through regional trend maps:

- Read `T2M` at the nearest latitude-longitude grid location.
- Decode supported time metadata and export dated CSV records.
- Combine a directory of monthly files, or all time steps in one file.
- Sort by dates; reject duplicate months and changing selected grid coordinates.
- Decode packed temperatures and flag missing or out-of-range values.
- Report gaps and incomplete years without filling missing observations.
- Calculate calendar-day-weighted annual means from 12 valid months.
- Fit a linear trend in degrees Celsius per decade.
- Report approximate 95% HAC confidence intervals, approximate p-values, fit quality,
  and a residual-correlation diagnostic.
- Export CSV/JSON plus an offline HTML report and SVG chart.
- Select multiple grid-cell centres using geographic bounds or an Ontario polygon.
- Export per-cell trends, coverage and selected centres as CSV/JSON/GeoJSON.
- Generate a static regional SVG map and an offline HTML report.
- Test the entire pipeline with synthetic data; no NASA account is needed for tests.

See [regional analysis](docs/REGIONAL.md) for commands, boundary attribution and
limitations. The interactive Climate Explorer below uses the committed Ontario
exports. ARCES does not calculate a province-wide average or correct per-cell inference for multiple comparisons.

## Interactive Climate Explorer (0.5.0 development)

Open **[ARCES Climate Explorer](explorer/index.html)** locally to explore the
Ontario record: a dark, pannable map with 398 cell centres, animated annual
temperatures from 1995–2024, full-period trend/coverage layers, cell charts and CSV
downloads. Place/coordinate search selects the nearest included grid centre.

```powershell
Start-Process .\explorer\index.html
```

Everything needed is bundled, including map geometry and Leaflet. No server,
API key or internet connection is required. On GitHub, download/clone the repo
and open this file locally; GitHub's source viewer does not run the application.
See [explorer documentation](docs/EXPLORER.md) for controls, attribution, limitations
and packaging an updated Ontario run. This displays historical climate data.

## Live website

[Open the ARCES Climate Explorer](https://ripliquid.github.io/ARCES/).

GitHub Actions validates and publishes only the allowlisted site bundle from
`main`. The live site includes the Earth-orbit branding, blue interface accent,
optional OLED mode, and the interactive Ontario case study. See
[deployment and hosting limits](docs/DEPLOYMENT.md), including the response-header
controls GitHub Pages cannot apply.

## Website publication

The **Publish ARCES website** workflow tests the public site, checks dependencies
and credentials, and deploys its allowlisted artifact to GitHub Pages after
relevant changes reach `main`. It can also be started manually from Actions.
The separate **Windows build and test** workflow validates the native CLI.

To prepare a local copy for the GitHub Pages project path:

```powershell
python tools/build_site.py --output build/pages-preview --base-path /ARCES/
python tools/check_site_security.py build/pages-preview
```

Choose a fresh output directory; the builder refuses a nonempty one. Publish only
the generated bundle, never the repository root. The default output is `dist/`
when `--output` is omitted.

GitHub Pages enforces HTTPS, but does **not** apply the generated Cloudflare
`_headers` file. The HTML content-security policy and script integrity remain
active; custom anti-framing and other response-header controls are unavailable
there. See [deployment and hosting limits](docs/DEPLOYMENT.md) and the
[security review](docs/SECURITY_REVIEW.md). For hosts that honor `_headers`, the
same builder also supports a root deployment with the default base path `/`.

## Ontario case study: 1995–2024

The [Ontario example](examples/ontario-1995-2024/README.md) analyzes 360 monthly
MERRA-2 files at **398 selected grid centres**, each with 30 complete years.
It includes the map, per-cell statistics, boundary provenance and an offline report.
These are grid-cell estimates, not a single Ontario-wide warming rate.

![Ontario cell-centre temperature trends, 1995–2024](examples/ontario-1995-2024/regional-trend.svg)

After downloading the monthly files, regenerate the analysis with:

```powershell
.\scripts\ontario.ps1 -InputDirectory "C:\path\to\monthly-files"
```

The helper builds/tests Release and writes a new results folder. It does not
download NASA data. See the case study for data requirements and interpretation.

## GitHub integration (0.5.0 development)

Check the latest stable ARCES release on demand:

```powershell
.\build\windows-static\Release\arces.exe check-update
```

This Windows command uses the GitHub Releases REST API to compare versions and
show release notes and a download-page link. No token is required, and it does not
download or install updates. It handles offline connections, timeouts, missing
releases and rate limits. Analysis commands remain offline. See
[GitHub API integration](docs/GITHUB_INTEGRATION.md) for behavior and privacy details.

Public support: [open an ARCES issue](https://github.com/RipLiquid/ARCES/issues)
or contact [RipLiquid on GitHub](https://github.com/RipLiquid).

## Quick start: Windows

Requirements: Visual Studio 2022 Build Tools with C++/Windows SDK, CMake 3.24+,
Git, and vcpkg. VS Code with C/C++ and CMake Tools extensions is recommended.

```powershell
git clone https://github.com/RipLiquid/ARCES.git
cd ARCES
```

If you do not already have vcpkg:

```powershell
git clone https://github.com/microsoft/vcpkg.git "$env:USERPROFILE\vcpkg"
$env:VCPKG_ROOT = "$env:USERPROFILE\vcpkg"
```

If it is already installed, set `VCPKG_ROOT` to its folder instead. The project pins
the package definitions to a Git revision. In a clean vcpkg checkout, use:

```powershell
$revision = (Get-Content .\vcpkg-commit.txt -Raw).Trim()
git -C "$env:VCPKG_ROOT" checkout --detach $revision
& "$env:VCPKG_ROOT\bootstrap-vcpkg.bat" -disableMetrics
```

Build and test:

```powershell
.\scripts\build.ps1
```

The helper can also locate vcpkg beside ARCES or in your user folder. If your
PowerShell policy prevents scripts, use the equivalent commands:

```powershell
cmake --preset windows-static
cmake --build --preset static-debug --parallel
ctest --preset static-debug
```

Release build: `.\scripts\build.ps1 -Configuration Release`, or use the
`static-release` build and test presets after configuring.

## Try a complete analysis without downloading data

```powershell
.\scripts\demo.ps1
```

This generates 15 years of **synthetic** monthly data, analyzes it, and prints a
path to `report.html`. Open that file in a browser. The known **1 C/decade** trend
is deliberately constructed for demonstration; it is not an observed NASA result.
The script creates a new result folder each time and preserves previous reports.

![Synthetic annual means and fitted trend](examples/synthetic/annual-trend.svg)

The committed [example report](examples/synthetic/report.html) and
[statistics](examples/synthetic/trend.json) are synthetic as well. Download/open
the HTML locally; GitHub displays its source rather than running the report.

## Use NASA data

Use [MERRA-2 monthly single-level diagnostics, M2TMNXSLV v5.12.4](https://doi.org/10.5067/AP1B0BA5PD2K),
variable `T2M` (air temperature at 2 metres, kelvin). MERRA-2 is a model-and-observation
reanalysis with approximately 0.5 degree latitude by 0.625 degree longitude spacing.
It is not a street-level or weather-station dataset.

1. Sign in to [Earthdata](https://urs.earthdata.nasa.gov/).
2. Open the collection's **Data Access → Earthdata Search** option.
3. Download the selected monthly `.nc4` files to `data/raw/`.
4. Keep original filenames and collection citations. Never commit access tokens.

The intended Ontario case-study period is January 1995–December 2024. Those 360
monthly files are **not included or downloaded automatically**. A single monthly
file can demonstrate extraction but cannot support an annual trend.

### Extract one file

```powershell
.\build\windows-static\Debug\arces.exe "data/raw/MERRA2_200.tavgM_2d_slv_Nx.199501.nc4" 43.65 -79.38
```

For the January 1995 sample, the selected grid coordinate is **43.5, -79.375** and
the extracted mean is approximately **271.409 K / -1.7414 C**. The decoded timestamp
is `1995-01-01T00:30:00`; it labels the monthly record, not an instantaneous reading.

Supply a new filename to export all time steps in that input file:

```powershell
.\build\windows-static\Debug\arces.exe "data/raw/MERRA2_200.tavgM_2d_slv_Nx.199501.nc4" 43.65 -79.38 "build/toronto-january.csv"
```

### Analyze a time series

```powershell
.\build\windows-static\Debug\arces.exe analyze "data/raw" 43.65 -79.38 --start 1995-01 --end 2024-12 --output "results/toronto-1995-2024"
```

`analyze` accepts a single file or a directory; directory discovery is nonrecursive
and includes `.nc`, `.nc4`, and `.cdf`. All matching files must be compatible monthly
products. Windows are inclusive. Unsupported or malformed files fail explicitly.

Output directories must be new. ARCES does not intentionally overwrite existing
outputs. Single-file CSV export requires an existing parent folder. All paths are
resolved relative to the current working directory unless absolute.

| Output | Contents |
|---|---|
| `monthly.csv` | Timestamp, selected coordinates, kelvin/Celsius, status, input source |
| `annual.csv` | Coverage, valid days, complete-year mean, partial mean, fitted value |
| `gaps.csv` | Missing calendar months and invalid/missing observations |
| `trend.json` | Trend, uncertainty, coverage, method, warnings |
| `annual-trend.svg` | Exportable annual-mean and fitted-trend chart |
| `report.html` | Offline summary with chart and links to result files |

The default minimum is **10 complete years**. With less data, exports still succeed,
but `trend.json` says `insufficient_data` and trend statistics are null. Do not treat
a successful process exit as proof that a trend was estimated.

Additional options:

```text
--start YYYY-MM    First included calendar month
--end YYYY-MM      Last included calendar month
--min-years N     Minimum complete years (>=3; default 10)
--hac-lag N       Nonnegative calendar-year lag limit; automatic if omitted
```

Exit code `0` indicates a completed operation; `1` indicates invalid input or failure.

## Testing and project layout

Ten CTest groups cover CLI errors, NetCDF fixture creation/extraction, timestamp
conversion, annual/statistical calculations, full multi-file exports, regional reading/trends, and Ontario boundary selection. Within
those groups are checks for leap years, missing months, duplicates, fill markers,
packing, output preservation, known trends, independent regression constants, polygon holes/islands, regional-to-point agreement, and offline GitHub update-response/version checks.

Additional Python and Node tests check the explorer's data fidelity, display
helpers, publication allowlist, browser policies, integrity and project URL paths.
Gitleaks scans authored files and Git history; OSV checks the bundled Leaflet
version for known advisories. These are point-in-time checks, not a guarantee of
zero vulnerabilities.

GitHub Actions builds and tests Debug and Release on Windows. Its job name remains
**Windows build and test** so it can be required by the main-branch ruleset.
The independent website workflow validates its static artifact before deployment.

```text
src/       CLI, NetCDF reader, time conversion, analysis and regional maps
explorer/  Offline web explorer, case study and bundled map assets
tests/     Native, browser-display, data-fidelity and publication security tests
scripts/   Windows build/test, synthetic demo and Ontario analysis helpers
docs/      Methods, validation, deployment and security review
examples/  Synthetic demo and preserved Toronto/Ontario real-data results
tools/     Reference statistics, web packaging, security and live-site checks
```

## Data attribution

Global Modeling and Assimilation Office & Pawson, S. (2015). *MERRA-2 monthly mean
single-level diagnostics, V5.12.4*. NASA Goddard Earth Sciences Data and Information
Services Center. https://doi.org/10.5067/AP1B0BA5PD2K

ARCES is licensed under the [MIT License](LICENSE).

NetCDF/HDF5, Boost and nlohmann-json have their own licenses. The explorer bundles
Leaflet (BSD-2-Clause) and Natural Earth context geometry (public domain). Ontario
boundary data retain the Statistics Canada / geoBoundaries terms recorded in
[boundary attribution](data/boundaries/README.md); the MIT code license does not
replace those data licenses.
