# Canadian climate explorer

For custom geographic rectangles across the native grid, use [Canada regional research](CANADA_REGIONS.md).

Canada uses NASA POWER's native MERRA-2 annual UTC grid, 0.5° latitude by
0.625° longitude, for 1995–2024. The Ontario Regions page retains its published
NASA M2TMNXSLV centre-based rectangular study series.

- T2M: annual mean temperature, °C.
- PRECTOTCORR: bias-corrected annual mean precipitation rate, mm/day.
- RH2M: annual mean relative humidity, %.
- WS10M: annual mean 10 m wind speed, m/s.

These are supplied annual mean-weighted POWER values. Precipitation is a rate,
and wind speed is the published mean speed. Values of the four variables are
not interchangeable with the Ontario study's native monthly temperature series.

## Geometry and weighting

The 2021 Census digital province/territory polygons are intersected with native
grid footprints in the WGS84 cylindrical equal-area projection (standard parallel 30°, equivalent
to EPSG:6933 parameters and extended to 90° for northern maritime boundaries). The cartographic
boundaries intersected with digital boundaries, with Natural Earth 1:10m lakes
subtracted, form the mapped land mask. Digital area minus mapped land defines
mapped water. The lake inventory is generalized and does not contain every
water body. These masks represent geographic overlap, not distinct atmospheric
land and water temperatures. Provincial area includes the waters in the digital
boundary. No legal or cadastral precision is implied. Display boundaries are
simplified separately and do not affect weights. The map defaults to the
cartographic outline in Statistics Canada Lambert projection (EPSG:3347);
the administrative outline is available as a toggle.

Each variable is weighted by its represented area. A year requires complete
valid area coverage. Regional trend intervals reuse ARCES OLS / Newey-West
lag 3 inference for 30 complete years. They do not describe measurement,
reanalysis, spatial sampling, or boundary uncertainty.

## Reproduction

Download 2021 province and territory boundary archives
[lpr_000a21a_e.zip and lpr_000b21a_e.zip](https://www12.statcan.gc.ca/census-recensement/2021/geo/sip-pis/boundary-limites/index2021-eng.cfm)
and [Natural Earth 1:10m lakes](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/).
The Statistics Canada archives used here were retrieved from the
[Data for Canada mirror](https://data.source.coop/dataforcanada/d4c-datapkg-statistical/archive/statcan/boundaries/2021/).
Place the files in an input folder with the lakes archive named lakes.zip.

Install the pinned geospatial dependencies with

> python -m pip install -r tools/requirements-canada.txt

Then run the builder. It caches NASA POWER annual UTC chunks.

> python tools/build_canada.py build/canada-input explorer/canada-data.js

The published package records SHA-256 hashes of each boundary archive, POWER
metadata and data chunks, native grid coordinates, weights and coverage.

## References

- [NASA POWER annual UTC archive](https://nasa-power.s3.amazonaws.com/merra2/temporal/power_merra2_annual_temporal_utc.zarr/.zmetadata), NASA Langley Research Center. [Data access documentation](https://power.larc.nasa.gov/docs/services/aws/).
- Statistics Canada, 2021 Census province and territory digital and cartographic boundary files. [Reference guide](https://www150.statcan.gc.ca/n1/pub/92-160-g/92-160-g2021002-eng.htm). Adapted for ARCES under the [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/terms-conditions/open-licence).
- Natural Earth, 1:10m lakes, public-domain geographic data.
