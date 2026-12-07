# Ontario seasonal temperatures

The bundled seasonal explorer uses 360 MERRA-2 M2TMNXSLV monthly NetCDF files
from the local Earthdata download. ARCES selected the same 398 grid centres as
the preserved Ontario case study. The new seasonal package's 11,940 annual
means agree with the original annual export to within 4 × 10⁻¹⁵ °C.

The analysis treats reanalysis temperatures as grid-cell values. NASA dataset
citation: [MERRA-2 M2TMNXSLV v5.12.4](https://doi.org/10.5067/AP1B0BA5PD2K).
The package includes the SHA-256 of the monthly export under `monthly_sha256`.

## Choose a reference period

Open [Seasons](../explorer/seasonal.html), select a grid centre, and choose
annual, winter, spring, summer, or fall. Each mean is weighted by calendar days
and requires every month of that period. Winter is December of the previous
year through February of the labelled year. Winter 1995 is incomplete because
the series begins in January 1995.

A reference gives each complete seasonal mean equal weight. The anomaly is
unavailable if any reference year lacks a complete season. The 1991–2020
button selects the WMO standard reference window and reports its coverage.
Using that reference for winter 1991 requires December 1990. The bundled
1995–2024 study provides 1995 onward.
[WMO climatological normals](https://community.wmo.int/site/knowledge-hub/programmes-and-initiatives/climate-services/wmo-climatological-normals)

## Use another run

Run the point command `arces analyze` or the regional command `arces region`
with `--monthly`, then use the resulting monthly CSV:

```powershell
python tools/build_seasonal.py results/your-run/monthly.csv --output results/your-run/seasonal.json
```

Open the JSON using the seasonal explorer's file picker. Use the same NASA
monthly product and matching grid to extend the published comparison.
