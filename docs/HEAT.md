# Heat Extremes

Open [Heat Extremes](../explorer/heat.html). Choose a station, map year, metric,
and temperature threshold. The count is the number of days whose daily
maximum strictly exceeds the threshold. The longest spell ends at a cooler
day, a missing day, or the end of the calendar year. A year with zero valid
days has no result. When coverage is incomplete, any reported count and spell
length are lower bounds.

The bundled example contains daily station observations from 2020–2024 near
Toronto, Ottawa, and Thunder Bay. It uses station-local dates. Reproduce it
with `python tools/build_heat_example.py --output build/heat-data.js`.
The package records each GeoMet request URL. Data Source: Environment and
Climate Change Canada. [ECCC data licence](https://eccc-msc.github.io/open-data/licence/readme_en/)

## Analyze a NASA MERRA-2 grid

Use the [M2SDNXSLV daily product](https://doi.org/10.5067/9SC1VNTWGWV3) and
select `T2MMAX` (daily maximum 2 m air temperature) from the original NASA
collection. Download the desired days and area into a folder. The timestamps
are treated as the product's UTC dates. The browser keeps station-local dates
and reanalysis UTC dates visibly labelled.

```powershell
.\build\windows-static\Release\arces.exe heat-export "C:\path\to\daily-files" --boundary data/boundaries/ontario.geojson --start 2024-01 --end 2024-12 --output results/ontario-heat-2024
python tools/build_heat.py results/ontario-heat-2024/daily.csv --output results/ontario-heat-2024/heat.json
```

Open that JSON using the file picker. The package supports up to 300,000
daily records and 1,000 locations per file. Use a smaller date range or
geographic subset for larger analyses. The selected year's CSV includes every
day, with blank values for gaps. The annual JSON records source, threshold,
coordinates, missing-day policy, counts and longest spells.
