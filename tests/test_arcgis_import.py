"""Validate the Python toolbox's export handling without an ArcGIS Pro license."""

import csv
from importlib.machinery import SourceFileLoader
from importlib.util import module_from_spec, spec_from_loader
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "examples/ontario-1995-2024"
LOADER = SourceFileLoader("arces_toolbox", str(ROOT / "gis/ARCES.pyt"))
SPEC = spec_from_loader(LOADER.name, LOADER)
toolbox = module_from_spec(SPEC)
LOADER.exec_module(toolbox)
FIELDS = [name for name, *_ in toolbox.ANNUAL_FIELDS]


class ArcGISImportTests(unittest.TestCase):
    def test_ontario_export_has_complete_reference_and_dated_records(self):
        cells, records, boundary = toolbox.read_exports(SOURCE)
        self.assertEqual(len(cells), 398)
        self.assertEqual(len(records), 11940)
        self.assertEqual(boundary["type"], "MultiPolygon")
        first_id = records[0][0]
        first_cell = [dict(zip(FIELDS, row)) for row in records if row[0] == first_id]
        reference = math.fsum(row["annual_mean_c"] for row in first_cell) / 30
        for row in first_cell:
            self.assertEqual(row["year_date"].isoformat(), f"{row['year']}-01-01T00:00:00")
            self.assertAlmostEqual(row["reference_mean_c"], reference, places=12)
            self.assertAlmostEqual(row["anomaly_c"], row["annual_mean_c"] - reference, places=12)

    def fixture(self, path):
        metadata = {"schema_version": 1, "variable": "T2M", "start_month": "1995-01",
                    "end_month": "2024-12", "selected_cells": 1, "boundary_file": None}
        properties = {name: None for name, *_ in toolbox.CELL_FIELDS}
        properties.update(cell_id="1_2", status="ok", reason="", complete_years=29,
                          observed_months=359, absent_months=1, missing_value_months=0)
        feature = {"type": "Feature", "geometry": {"type": "Point", "coordinates": [-79, 44]},
                   "properties": properties}
        (path / "regional.json").write_text(json.dumps(metadata), encoding="utf-8")
        (path / "cells.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": [feature]}),
                                            encoding="utf-8")
        annual = {"cell_id": "1_2", "latitude": 44, "longitude": -79, "year": 1995,
                  "observed_months": 11, "valid_months": 11, "valid_days": 334, "complete": "false",
                  "annual_mean_c": "", "partial_mean_c": 3, "missing_months": "1995-01"}
        with (path / "annual.csv").open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, fieldnames=annual.keys())
            writer.writeheader()
            writer.writerow(annual)
            for year in range(1996, 2025):
                writer.writerow(annual | {"year": year, "observed_months": 12, "valid_months": 12,
                                          "valid_days": 366 if year % 4 == 0 else 365,
                                          "complete": "true", "annual_mean_c": 0,
                                          "partial_mean_c": 0, "missing_months": ""})

    def test_incomplete_reference_preserves_null_and_zero_without_boundary(self):
        with TemporaryDirectory() as directory:
            path = Path(directory)
            self.fixture(path)
            _, records, boundary = toolbox.read_exports(path)
            self.assertIsNone(boundary)
            incomplete, complete = (dict(zip(FIELDS, row)) for row in records[:2])
            self.assertEqual(incomplete["partial_mean_c"], 3)
            self.assertIsNone(incomplete["annual_mean_c"])
            self.assertEqual(complete["annual_mean_c"], 0)
            self.assertIsNone(complete["reference_mean_c"])
            self.assertIsNone(complete["anomaly_c"])

    def test_duplicate_and_wrong_location_annual_rows_are_rejected(self):
        for duplicate, message in ((True, "Duplicate annual"), (False, "Annual coordinates disagree")):
            with self.subTest(duplicate=duplicate), TemporaryDirectory() as directory:
                path = Path(directory)
                self.fixture(path)
                annual_file = path / "annual.csv"
                lines = annual_file.read_text(encoding="utf-8").splitlines()
                if duplicate:
                    lines.append(lines[1])
                else:
                    lines[1] = lines[1].replace(",44,", ",45,")
                annual_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
                with self.assertRaisesRegex(ValueError, message):
                    toolbox.read_exports(path)

    def test_boundary_collection_uses_selected_feature(self):
        with TemporaryDirectory() as directory:
            path = Path(directory)
            polygon = {"type": "Polygon", "coordinates": [[[-79, 44], [-78, 44], [-79, 45], [-79, 44]]]}
            collection = {"type": "FeatureCollection", "features": [
                {"type": "Feature", "properties": {"NAME": "First"}, "geometry": polygon},
                {"type": "Feature", "properties": {"name": "Second"}, "geometry": None},
            ]}
            (path / "boundary.geojson").write_text(json.dumps(collection), encoding="utf-8")
            meta = {"boundary_file": "boundary.geojson", "boundary_feature": "First"}
            self.assertEqual(toolbox.read_boundary(path, meta), polygon)
            with self.assertRaisesRegex(ValueError, "selected boundary"):
                toolbox.read_boundary(path, meta | {"boundary_feature": ""})


if __name__ == "__main__":
    unittest.main()
