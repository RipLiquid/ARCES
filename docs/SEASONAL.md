# Ontario seasonal temperatures

The bundled seasonal explorer uses 360 MERRA-2 M2TMNXSLV monthly NetCDF files
from the local Earthdata download. ARCES selected the same 398 grid centres as
the preserved Ontario case study. The new seasonal package's 11,940 annual
means agree with the original annual export to within 4 × 10⁻¹⁵ °C.

The analysis treats reanalysis temperatures as grid-cell values. NASA dataset
citation: [MERRA-2 M2TMNXSLV v5.12.4](https://doi.org/10.5067/AP1B0BA5PD2K).
The package includes the SHA-256 of the monthly export under `monthly_sha256`.
