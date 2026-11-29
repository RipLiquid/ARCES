"""Export fidelity and malformed-input checks; no network or NASA downloads."""
import csv
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("builder", ROOT / "tools/build_explorer.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class ExplorerPackageTests(unittest.TestCase):
    def test_committed_package_matches_source_exports_exactly(self):
        raw = (ROOT / "explorer/data.js").read_text(encoding="utf-8")
        committed = json.loads(raw[len(builder.PREFIX):].rstrip(";\n"))
        self.assertEqual(committed, builder.package(ROOT / "examples/ontario-1995-2024"))
        self.assertEqual(len(committed["cells"]), 398)

    def test_vendored_asset_hashes(self):
        manifest = json.loads((ROOT / "explorer/vendor/manifest.json").read_text(encoding="utf-8"))
        for name, expected in manifest["files"].items():
            self.assertEqual(hashlib.sha256((ROOT / "explorer" / name).read_bytes()).hexdigest(), expected)

    def fixture(self, path, annual):
        metadata = {"schema_version": 1, "variable": "T2M", "start_month": "2000-01", "end_month": "2001-12", "selected_cells": 1}
        (path / "regional.json").write_text(json.dumps(metadata), encoding="utf-8")
        (path / "boundary.geojson").write_text('{"type":"FeatureCollection","features":[]}', encoding="utf-8")
        (path / "boundary.source.json").write_text('{}', encoding="utf-8")
        row = {"cell_id":"1_2", "latitude":"44", "longitude":"-79", "status":"insufficient_data", "reason":"Too few years", "complete_years":"1", "observed_months":"12", "absent_months":"12", "missing_value_months":"0", "hac_lag_calendar_years":"", "slope_c_per_decade":"", "ci95_lower_c_per_decade":"", "ci95_upper_c_per_decade":"", "approximate_p_value":""}
        with (path / "regional.csv").open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, fieldnames=row.keys()); writer.writeheader(); writer.writerow(row)
        with (path / "annual.csv").open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, fieldnames=annual[0].keys()); writer.writeheader(); writer.writerows(annual)

    @staticmethod
    def annual_row(**overrides):
        row = {"cell_id":"1_2", "latitude":"44", "longitude":"-79", "year":"2000", "complete":"true", "valid_months":"12", "annual_mean_c":"0"}
        return row | overrides

    def test_missing_annual_records_preserve_null_and_zero(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            self.fixture(path, [self.annual_row()])
            cell = builder.package(path)["cells"][0]
            self.assertEqual(cell["annual"], [0, None])
            self.assertIsNone(cell["slope"])

    def test_duplicate_cell_year_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            self.fixture(path, [self.annual_row(), self.annual_row()])
            with self.assertRaisesRegex(ValueError, "Duplicate annual"):
                builder.package(path)

    def test_text_newlines_do_not_change_package(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            self.fixture(path, [self.annual_row()])
            expected = builder.package(path)
            for file in path.iterdir():
                if not file.name.endswith(".geojson"):
                    file.write_bytes(file.read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n"))
            self.assertEqual(expected, builder.package(path))

    def test_nonfinite_and_coordinate_mismatch_rejected(self):
        for override in ({"annual_mean_c":"nan"}, {"latitude":"45"}, {"valid_months":"11"}):
            with self.subTest(override=override), tempfile.TemporaryDirectory() as directory:
                path = Path(directory)
                self.fixture(path, [self.annual_row(**override)])
                with self.assertRaises(ValueError):
                    builder.package(path)


if __name__ == "__main__":
    unittest.main()
