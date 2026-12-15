# Ontario seasonal temperatures

The bundled series covers 1991–2024 at the same 398 grid centres as the Ontario
case study. Seasons defaults to the 1991–2020 WMO standard reference period.
All 30 reference years are complete for every centre and season, including
winter 1991. [WMO climatological normals](https://community.wmo.int/site/knowledge-hub/programmes-and-initiatives/climate-services/wmo-climatological-normals)

## Choose a reference period

Open [Seasons](../explorer/seasonal.html), select a grid centre, and choose
annual, winter, spring, summer, or fall. Each mean is weighted by calendar days
and requires every month of that period. Winter covers December of the previous
year through February of the labelled year.

A reference gives each complete seasonal mean equal weight. Anomalies are
available when all years in the chosen reference window have complete seasons.
Select **Use 1991–2020** to restore the standard window. The seasonal CSV
records the selected window, reference mean, anomalies, and input fingerprint.
Use the [explorer guide](EXPLORER.md) for the annual map and Compare workflows,
which use the published 1995–2024 Ontario case study.

## Data and reproduction

The series uses monthly MERRA-2 M2TMNXSLV v5.12.4 2 m air temperature. It
combines the NCAR Geoscience Data Exchange annual copies for December 1990
through December 1994 with the 360 monthly Earthdata files for 1995–2024.
The December 1990 value supplies the first month of winter 1991. An exact
comparison of the two archives for 1995 matched all 4,776 temperatures across
the 398 selected centres. The extended series preserves the original annual
values over 1995–2024. Values represent grid cells.
[NASA MERRA-2 M2TMNXSLV](https://doi.org/10.5067/AP1B0BA5PD2K) ·
[NCAR GDEX archive](https://doi.org/10.5065/GTE7-AV53)

The [source manifest](../data/seasonal/ontario.source.json) records archive URLs,
checksums, and the input fingerprint used by the extension. To rebuild the
bundled dataset, place the 1990–1994 NCAR files and the 1995–2024 Earthdata
files together in one input directory.

```powershell
arces region data/raw/seasonal --boundary data/boundaries/ontario.geojson --start 1990-12 --end 2024-12 --monthly --output results/seasonal
python tools/build_seasonal.py results/seasonal/monthly.csv --first-year 1991 --last-year 2024 --output results/seasonal/seasonal-data.js
```

To open results from another point or regional run, export its monthly CSV
with `--monthly`, build a package with the same Python command and a `.json`
output filename, then choose that file under **Use your own ARCES results**.
