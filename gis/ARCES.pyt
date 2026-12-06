"""ArcGIS Pro Python toolbox for local ARCES regional exports."""

import csv
from datetime import datetime
import json
import math
from pathlib import Path
import re


REFERENCE_START = 1995
REFERENCE_END = 2024

CELL_FIELDS = (
    ("cell_id", "TEXT", 64),
    ("status", "TEXT", 32),
    ("reason", "TEXT", 512),
    ("complete_years", "LONG"),
    ("observed_months", "LONG"),
    ("absent_months", "LONG"),
    ("missing_value_months", "LONG"),
    ("hac_lag_calendar_years", "LONG"),
    ("slope_c_per_decade", "DOUBLE"),
    ("ci95_lower_c_per_decade", "DOUBLE"),
    ("ci95_upper_c_per_decade", "DOUBLE"),
    ("approximate_p_value", "DOUBLE"),
    ("r_squared", "DOUBLE"),
)

ANNUAL_FIELDS = (
    ("cell_id", "TEXT", 64),
    ("year", "SHORT"),
    ("year_date", "DATE"),
    ("observed_months", "SHORT"),
    ("valid_months", "SHORT"),
    ("valid_days", "SHORT"),
    ("complete", "SHORT"),
    ("annual_mean_c", "DOUBLE"),
    ("partial_mean_c", "DOUBLE"),
    ("missing_months", "TEXT", 512),
    ("reference_start_year", "SHORT"),
    ("reference_end_year", "SHORT"),
    ("reference_mean_c", "DOUBLE"),
    ("anomaly_c", "DOUBLE"),
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def finite(value):
    result = float(value)
    require(math.isfinite(result), "Expected a finite number")
    return result


def read_cells(source, metadata):
    collection = read_json(source / "cells.geojson")
    require(collection["type"] == "FeatureCollection" and "crs" not in collection,
            "Expected WGS84 cell features")
    cells = {}
    for feature in collection["features"]:
        geometry = feature["geometry"]
        require(feature["type"] == "Feature" and geometry["type"] == "Point"
                and "crs" not in feature and "crs" not in geometry, "Expected WGS84 cell points")
        lon, lat = map(finite, geometry["coordinates"])
        require(-180 <= lon <= 180 and -90 <= lat <= 90, "Invalid cell coordinates")

        properties = feature["properties"]
        cell_id = properties["cell_id"]
        require(isinstance(cell_id, str) and len(cell_id) <= 64
                and re.fullmatch(r"[0-9]+_[0-9]+", cell_id) and cell_id not in cells,
                "Invalid or duplicate cell ID")
        for name, kind, *length in CELL_FIELDS:
            value = properties[name]
            if name in ("hac_lag_calendar_years", "slope_c_per_decade",
                        "ci95_lower_c_per_decade", "ci95_upper_c_per_decade",
                        "approximate_p_value", "r_squared") and value is None:
                continue
            if kind == "TEXT":
                require(isinstance(value, str) and len(value) <= length[0],
                        f"Invalid {name} for {cell_id}")
            elif kind == "LONG":
                require(type(value) is int and 0 <= value <= 2**31 - 1,
                        f"Invalid {name} for {cell_id}")
            else:
                require(type(value) in (int, float) and math.isfinite(value),
                        f"Invalid {name} for {cell_id}")
        cells[cell_id] = ((lon, lat), properties)

    require(len(cells) == metadata["selected_cells"] > 0, "Selected-cell count disagrees")
    return cells


def annual_records(source, cells, first_year, last_year):
    rows = {}
    with (source / "annual.csv").open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            cell_id, year = row["cell_id"], int(row["year"])
            require(cell_id in cells and first_year <= year <= last_year,
                    "Unknown annual cell/year")
            key = cell_id, year
            require(key not in rows, "Duplicate annual cell/year")
            coordinate = finite(row["longitude"]), finite(row["latitude"])
            require(coordinate == cells[cell_id][0], "Annual coordinates disagree")
            observed, valid, days = (int(row[name]) for name in
                                     ("observed_months", "valid_months", "valid_days"))
            require(0 <= valid <= observed <= 12 and 0 <= days <= 366,
                    "Invalid annual coverage")
            require(row["complete"] in ("true", "false"), "Invalid complete-year flag")
            complete = row["complete"] == "true"
            require(complete == (valid == 12) and complete == bool(row["annual_mean_c"]),
                    "Annual mean and complete-year coverage disagree")
            mean = finite(row["annual_mean_c"]) if complete else None
            partial = finite(row["partial_mean_c"]) if row["partial_mean_c"] else None
            missing = row["missing_months"]
            require(len(missing) <= 512, "Invalid missing month list")
            rows[key] = (observed, valid, days, int(complete), mean, partial, missing)

    records = []
    for cell_id, (_, properties) in cells.items():
        years = range(first_year, last_year + 1)
        cell_rows = [(year, rows[cell_id, year]) for year in years if (cell_id, year) in rows]
        require(len(cell_rows) == len(years), f"Annual rows are missing for {cell_id}")
        complete_years = {year: data[4] for year, data in cell_rows if data[4] is not None}
        require(len(complete_years) == properties["complete_years"],
                f"Complete-year count disagrees for {cell_id}")
        reference_years = range(REFERENCE_START, REFERENCE_END + 1)
        reference = (sum(complete_years[year] for year in reference_years) / len(reference_years)
                     if all(year in complete_years for year in reference_years) else None)
        for year, data in cell_rows:
            mean = data[4]
            anomaly = mean - reference if mean is not None and reference is not None else None
            records.append((cell_id, year, datetime(year, 1, 1), *data,
                            REFERENCE_START, REFERENCE_END, reference, anomaly))
    return records


def boundary_label(feature):
    properties = feature.get("properties") or {}
    for key in ("name", "shapeName", "NAME"):
        value = properties.get(key)
        if isinstance(value, str):
            return value
    return ""


def read_boundary(source, metadata):
    filename = metadata.get("boundary_file")
    if filename is None:
        return None
    require(filename == "boundary.geojson", "Unexpected boundary filename")
    boundary = read_json(source / filename)
    require("crs" not in boundary, "Expected a WGS84 boundary")
    if boundary["type"] == "FeatureCollection":
        name = metadata.get("boundary_feature")
        features = [feature for feature in boundary["features"]
                    if not name or boundary_label(feature) == name]
        require(len(features) == 1, "Could not identify the selected boundary feature")
        boundary = features[0]
    require("crs" not in boundary, "Expected a WGS84 boundary feature")
    geometry = boundary["geometry"] if boundary["type"] == "Feature" else boundary
    require(geometry["type"] in ("Polygon", "MultiPolygon") and "crs" not in geometry,
            "Expected WGS84 Polygon or MultiPolygon boundary")
    return geometry


def read_exports(source):
    metadata = read_json(source / "regional.json")
    require(metadata["schema_version"] == 1 and metadata["variable"] == "T2M",
            "Expected ARCES regional T2M schema version 1")
    first = int(metadata["start_month"][:4])
    last = int(metadata["end_month"][:4])
    require(1583 <= first <= last <= 9999, "Invalid regional year range")
    cells = read_cells(source, metadata)
    return cells, annual_records(source, cells, first, last), read_boundary(source, metadata)


def add_fields(arcpy, dataset, fields):
    arcpy.management.AddFields(str(dataset), [
        [name, kind, "", length[0] if length else None] for name, kind, *length in fields
    ])


def populate(arcpy, gdb, cells, annual, boundary):
    wgs84 = arcpy.SpatialReference(4326)
    points = str(gdb / "arces_cells")
    table = str(gdb / "arces_annual")
    yearly = str(gdb / "arces_annual_points")
    arcpy.management.CreateFeatureclass(str(gdb), "arces_cells", "POINT", spatial_reference=wgs84)
    arcpy.management.CreateTable(str(gdb), "arces_annual")
    arcpy.management.CreateFeatureclass(str(gdb), "arces_annual_points", "POINT", spatial_reference=wgs84)
    add_fields(arcpy, points, CELL_FIELDS)
    add_fields(arcpy, table, ANNUAL_FIELDS)
    add_fields(arcpy, yearly, ANNUAL_FIELDS)

    names = [name for name, *_ in CELL_FIELDS]
    with arcpy.da.InsertCursor(points, ["SHAPE@XY", *names], explicit=True) as cursor:
        for coordinate, properties in cells.values():
            cursor.insertRow((coordinate, *(properties[name] for name in names)))

    names = [name for name, *_ in ANNUAL_FIELDS]
    with arcpy.da.InsertCursor(table, names, explicit=True) as cursor:
        for row in annual:
            cursor.insertRow(row)
    with arcpy.da.InsertCursor(yearly, ["SHAPE@XY", *names], explicit=True) as cursor:
        for row in annual:
            cursor.insertRow((cells[row[0]][0], *row))

    arcpy.management.CreateRelationshipClass(
        points, table, str(gdb / "arces_cell_years"), "SIMPLE",
        "Annual records", "Grid centre", "NONE", "ONE_TO_MANY", "NONE",
        "cell_id", "cell_id",
    )
    if boundary is not None:
        arcpy.management.CreateFeatureclass(str(gdb), "arces_boundary", "POLYGON", spatial_reference=wgs84)
        shape = arcpy.AsShape(boundary, False)
        require(shape.pointCount > 0, "The selected boundary has no points")
        with arcpy.da.InsertCursor(str(gdb / "arces_boundary"), ["SHAPE@"]) as cursor:
            cursor.insertRow((shape,))


def import_results(source, output):
    import arcpy

    require(output.suffix.lower() == ".gdb" and output.parent.is_dir(),
            "Choose a new .gdb in an existing folder")
    require(not output.exists(), f"Output already exists: {output}")
    cells, annual, boundary = read_exports(source)
    with arcpy.EnvManager(overwriteOutput=False):
        created = Path(arcpy.management.CreateFileGDB(
            str(output.parent), output.name).getOutput(0))
        try:
            populate(arcpy, created, cells, annual, boundary)
        except Exception:
            try:
                arcpy.management.Delete(str(created))
            except Exception as error:
                arcpy.AddWarning(f"Could not remove the incomplete geodatabase: {error}")
            raise
    return len(cells), len(annual)


class Toolbox:
    def __init__(self):
        self.label = "ARCES"
        self.alias = "arces"
        self.tools = [ImportARCESResults]


class ImportARCESResults:
    def __init__(self):
        self.label = "Import ARCES Results"
        self.description = "Convert regional ARCES results to a file geodatabase for mapping and time playback."

    def getParameterInfo(self):
        import arcpy

        source = arcpy.Parameter(displayName="Regional results folder", name="results_folder",
                                 datatype="DEFolder", parameterType="Required", direction="Input")
        output = arcpy.Parameter(displayName="New output file geodatabase", name="output_gdb",
                                 datatype="DEWorkspace", parameterType="Required", direction="Output")
        output.filter.list = ["Local Database"]
        return [source, output]

    def execute(self, parameters, messages):
        source, output = (Path(parameter.valueAsText) for parameter in parameters[:2])
        try:
            cells, records = import_results(source, output)
        except (KeyError, OSError, TypeError, ValueError) as error:
            messages.addErrorMessage(f"ARCES import failed: {error}")
            raise
        messages.addMessage(f"Imported {cells} grid centres and {records} annual records.")
        messages.addMessage("Add arces_annual_points to the map and enable time on year_date.")
