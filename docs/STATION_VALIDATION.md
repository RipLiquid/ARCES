# Canadian station validation

The [Stations page](../explorer/station-validation.html) compares MERRA-2 with
homogenized monthly temperature observations from Environment and Climate
Change Canada. The bundled benchmark uses a fixed 1995–2020 window and three
Ontario stations. It shows station location, matched grid centre, geographic
distance, paired years, bias, mean absolute error, and root mean squared error.

| Station | Paired years | Grid distance | Mean grid minus station |
| --- | ---: | ---: | ---: |
| Toronto Pearson | 26 / 26 | 35.9 km | −1.13 °C |
| Ottawa CDA RCS | 24 / 26 | 42.9 km | −0.17 °C |
| Thunder Bay | 24 / 26 | 14.8 km | −0.39 °C |

The nearest included grid centre is selected using great-circle distance.
Each annual mean requires all 12 monthly means and uses calendar-day weights.
Error statistics use years valid in both series. A station and a grid cell
sample different areas. Local terrain, land use, water, and observing methods
can affect their agreement. These three sites characterize a small benchmark.

## Reproduce a report

Use an ARCES regional monthly export and a saved station input. The examples
use the [preserved AHCCD snapshots](../examples/station-validation/README.md).

```powershell
python tools/station_validation.py results/research-ontario/monthly.csv --snapshot examples/station-validation/ahccd-6158731.json --from-year 1995 --to-year 2020 --output results/toronto-validation
```

Use `--station 6158731` in place of `--snapshot <file>` to retrieve the current
ECCC data. The report records the query and the monthly-export hash.

Data Source: Environment and Climate Change Canada.
[ECCC data licence](https://eccc-msc.github.io/open-data/licence/readme_en/) ·
[AHCCD technical methods](https://www.canada.ca/en/environment-climate-change/services/climate-change/canadian-centre-climate-services/display-download/technical-documentation-adjusted-climate-data.html)
