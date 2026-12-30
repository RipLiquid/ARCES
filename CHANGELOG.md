# Changelog

## 0.9.0 — Canada regional research (preview)

- Compare custom geographic rectangles across the native Canadian POWER grid, with four climate variables, ellipsoidal area weights, annual trends, coverage and reproducible CSV/JSON exports.

## 0.8.0 — Canadian climate explorer (preview)

- Canadian province and territory comparisons, boundary-overlap weighting, mapped land and water masks, four climate variables and downloadable research reports.

## 0.7.0 — Regional research (preview)

- Draw custom rectangular regions, compare area-weighted annual temperatures, and export trends and coverage.

## 0.6.0 — Research workflows

- Ontario place and period comparison, share links, and analysis downloads.
- Complete 1991–2020 seasonal normals and anomalies at 398 Ontario grid centres, with coverage checks and local ARCES import.
- ECCC station benchmarks with paired coverage, bias, and error metrics.
- Heat Extremes map and daily NetCDF export with configurable threshold and reproducible counts.
- Browser tests verify share links, comparison downloads, and seasonal reference values.
- CI keeps the newest run for each pull request and the main branch.
- Windows x64 build artifacts include license notices and a SHA-256 checksum.
- Annual anomaly layer, chart and CSV export relative to each centre's complete
  1995–2024 reference, with a fixed zero-centred map scale.
- ArcGIS Pro toolbox for regional exports with related annual records, time-ready
  anomaly points, and optional selection boundary in a file geodatabase.

## 0.5.0 — Climate Explorer and Windows download

- Publication-only file allowlist, CSP/security-header configuration, per-script
  integrity, safe metadata/DOM handling and a documented static-site threat model.
- Security regression tests, redacted Gitleaks history/worktree scans, OSV browser
  dependency checks and a post-deployment HTTPS verification command.
- GitHub Pages publishes the validated explorer and Ontario case study.
- Windows x64 release ZIP with the CLI, license notices, and a SHA-256 checksum.
- Offline interactive Ontario Climate Explorer with a dark vector basemap,
  year slider/playback, fixed temperature scale, full-period trend/coverage layers,
  selected-cell chart, local place/coordinate search, and annual CSV downloads.
- Deterministic packager preserving the existing Ontario exports and provenance;
  bundled Leaflet/Natural Earth assets, attribution and offline fidelity tests.
- Opt-in `arces check-update` command using the public GitHub Releases REST API.
- Semantic version comparison, stable-release validation, plain-text release notes
  and project release/download links. No automatic downloads or installation.
- Native Windows HTTPS transport with certificate verification, phase timeouts,
  bounded response reads, redirect limits and rate-limit/error handling.
- Offline response/version tests and public GitHub support documentation.


## 0.4.0 — Regional analysis and static map

- Shared point/regional NetCDF validation and decoding; one open per input file.
- Inclusive geographic bounds, descending axes and normalized longitudes.
- Per-cell annual aggregation and OLS/HAC trends with coverage and null results
  for insufficient data; duplicate-month and changing-grid rejection.
- WGS84 GeoJSON polygon selection with holes, islands and boundary-edge inclusion;
  individual polygons validated with Boost.Geometry, components treated as a union.
- Versioned Ontario boundary with source/license attribution and checksums.
- Regional CSV, annual/gap tables, cell-centre GeoJSON and run metadata.
- Static SVG trend map with a symmetric zero-centred scale, coverage, unavailable
  markers, approximate-interval outlines, and boundary geometry.
- Offline regional HTML report with methods, attribution and export links.
- Reader, boundary, map and end-to-end regional CLI tests.
- Published Ontario example with 398 cell-centre trends, source attribution and
  an offline report; one-command regeneration from user-supplied monthly files.

This milestone does not calculate
a province-wide average or perform area clipping or multiple-testing correction.


## 0.3.0 — Trend-analysis development milestone

- Modular C++ core separating NetCDF access, analysis, and the CLI.
- Dated CSV export with full numeric precision and overwrite checks.
- Directory or multi-time-step input, sorted by decoded metadata.
- Date windows, duplicate-month rejection, grid-location consistency checks.
- Missing-value markers, raw valid ranges, and packed temperature decoding.
- Missing-month reports and day-weighted annual means requiring 12 valid months.
- OLS trends in degrees Celsius per decade, approximate Newey-West HAC intervals,
  approximate two-sided p-values, R squared, and a residual correlation diagnostic.
- Machine-readable JSON, CSV outputs, an offline HTML report, and an SVG chart.
- Synthetic multi-year demo, regression-reference checks, and expanded CI tests.

This milestone stops at a single selected grid location. GIS clipping, province-wide
spatial analysis, and interactive maps remain future work.
