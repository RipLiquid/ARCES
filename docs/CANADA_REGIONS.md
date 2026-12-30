# Canada regional research

The [Canada Regions tool](../explorer/canada-regions.html) compares two custom
latitude/longitude rectangles using the same 1995–2024 annual NASA POWER
MERRA-2 UTC archive as the provincial [Canada explorer](CANADA.md). It includes
temperature (T2M, °C), corrected precipitation rate (PRECTOTCORR, mm/day),
relative humidity (RH2M, %) and wind speed (WS10M, m/s).

Select two presets, type coordinates, or draw two opposite corners for each
area. The selected geographic bounds must fit within the published grid extent
(39.75–90° N, 145.3125–49.6875° W). The rectangles include all intersecting
native grid footprints, including ocean and neighbouring countries; no
administrative or land/water mask is applied. For that analysis use the
provincial tool. Map labels and presets are geographic orientation only.

## Aggregation and inference

The native grid is 0.5° latitude × 0.625° longitude, clipped at the pole.
Each cell contributes its intersection with the selected rectangle. Area is the
analytical integral of WGS84 ellipsoid surface area, equivalent to a cylindrical
equal-area projection. For eccentricity e, equatorial radius a and latitude φ,
the strip integral per radian of longitude is

```
q(φ) = a²(1−e²)/2 × [sin(φ)/(1−e² sin²(φ)) + atanh(e sin(φ))/e]
area = (λeast−λwest) × [q(φnorth)−q(φsouth)]
```

The annual mean is the sum of cell value × intersection area divided by
represented area. An annual value is suppressed if any positively weighted
cell is missing. Both region series and their paired B−A difference are
fitted using the existing OLS/Newey–West lag-3 estimator on 30 complete annual
records, with finite-sample correction and approximate Student-t intervals.
The same cell may contribute to both study areas; these are descriptive
paired comparisons and do not establish causal effects.

The CSV contains annual values, differences and represented-area coverage
fractions. The JSON preserves bounds, native coordinates, exact intersection
weights, annual series, trends, variable units, and SHA-256 hashes of the
input archive chunks and variable payload. Area weights can be independently
verified using an equal-area projection. All data and calculations run offline.

## Rebuilding the dataset

Use the pinned dependencies in tools/requirements-canada.txt and the cached
NASA POWER inputs described in [CANADA.md](CANADA.md):

```powershell
python tools/build_canada_grid.py build/canada-input explorer/canada-grid-data.js
```

The builder requires the archive hashes and coordinate arrays to match the
existing provincial package. Values are serialized losslessly as little-endian
float32, cell-major (latitude, longitude, year), encoded as base64 inside a
single inert JSON assignment. NaN denotes missing data. Reanalysis estimates
represent coarse grid footprints, not local measurements; the map is a
geographic display and is not equal-area. See [CANADA.md](CANADA.md) for data
source and boundary attribution.
