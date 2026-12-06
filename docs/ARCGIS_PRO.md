# Import ARCES results into ArcGIS Pro

The [ARCES Python toolbox](https://github.com/RipLiquid/ARCES/blob/main/gis/ARCES.pyt) converts a regional results folder
into a new file geodatabase on your computer. It runs with ArcGIS Pro's ArcPy
environment. The import was tested with ArcGIS Pro 3.8.

1. Open a project in ArcGIS Pro. In the **Catalog** pane, add a folder connection
   to the ARCES checkout.
2. Browse to `gis/ARCES.pyt` and open **Import ARCES Results**.
3. For **Regional results folder**, select `examples/ontario-1995-2024` or a
   folder produced by `arces region`. The tool reads `regional.json`,
   `cells.geojson`, `annual.csv`, and the boundary if recorded in the run metadata.
4. For **New output file geodatabase**, enter a new path such as
   `C:\GIS\ontario-climate.gdb`. The parent folder must already exist. Run the
   tool, then browse to the new geodatabase in Catalog.

| Output | Use |
| --- | --- |
| `arces_cells` | WGS84 points with per-centre trend, uncertainty, and coverage. Symbolize by `slope_c_per_decade`. |
| `arces_annual` | Annual means, coverage, and anomalies by `cell_id` and year. |
| `arces_cell_years` | One-to-many relationship from a centre to its annual records. |
| `arces_annual_points` | WGS84 points with the same annual attributes and a date for time playback. |
| `arces_boundary` | The selected polygon if the source run used a boundary. |

## Play annual anomalies

Add `arces_annual_points` to the map. Open the layer's **Properties → Time** and
configure time using a single field, `year_date`. Each date is January 1 of the
record's year. Use one-year steps in the time slider and a diverging colour ramp
centred on zero for `anomaly_c`. Use `annual_mean_c` to map the absolute
temperature. [ArcGIS Pro time slider](https://pro.arcgis.com/en/pro-app/latest/help/mapping/time/visualize-temporal-data-using-the-time-slider.htm)

An anomaly is the complete, calendar-day-weighted annual mean minus the mean
of the centre's 30 complete annual means from 1995 through 2024, with equal
weight per year in the reference. `reference_mean_c` and `anomaly_c` are null
when that reference is incomplete. An incomplete target year also has a null
anomaly. The toolbox keeps its coverage and partial mean fields.

Check [the Ontario example](../examples/ontario-1995-2024/README.md) for data
provenance. The example imports 398 centres, 11,940 dated annual records, and
one provincial boundary. These estimates describe reanalysis grid centres.
