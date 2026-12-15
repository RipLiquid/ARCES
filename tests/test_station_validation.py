from calendar import monthrange
import hashlib
import json
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from station_validation import evaluate, select_cell


class StationValidationTests(unittest.TestCase):
    def test_pair_only_complete_years(self):
        months = {(year, month): 2.0 for year in (2000, 2001) for month in range(1, 13)}
        cells = [{"id": "1_2", "lat": 44.0, "lon": -79.0, "monthly": months}]
        observed = {f"{year}-{month:02d}": 3.0 for year, month in months}
        observed["2000-01"] = None
        station = {"station_id": "6158731", "latitude": 44.0, "longitude": -79.0,
                   "source_url": "https://api.weather.gc.ca/", "monthly": observed}
        report = evaluate(cells, station, 2000, 2001)
        self.assertIsNone(report["rows"][0]["grid_minus_station_c"])
        self.assertEqual(report["sample"], {"requested_years": 2, "paired_years": 1,
                                           "mean_bias_c": -1, "mae_c": 1, "rmse_c": 1})
        self.assertEqual(report["distance_km"], 0)
        self.assertEqual(evaluate(cells, station, 2000, 2000)["sample"]["paired_years"], 0)

    def test_grid_override_and_minimum_geographic_distance(self):
        cells = [{"id": "1_2", "lat": 44.0, "lon": -79.0}, {"id": "1_3", "lat": 45.0, "lon": -79.0}]
        station = {"latitude": 44.1, "longitude": -79.0}
        self.assertEqual(select_cell(cells, station)[0]["id"], "1_2")
        self.assertEqual(select_cell(cells, station, "1_3")[0]["id"], "1_3")
        with self.assertRaises(ValueError):
            select_cell(cells, station, "9_9")


    def test_published_benchmarks_match_frozen_observations_and_grid_values(self):
        root = Path(__file__).resolve().parents[1]
        code = (root / "explorer/station-data.js").read_text(encoding="utf-8")
        reports = json.loads(code.removeprefix("window.ARCES_STATIONS = ").rstrip(";\n"))["reports"]
        grid_source = (root / "explorer/seasonal-data.js").read_text(encoding="utf-8")
        grid = json.loads(grid_source.removeprefix("window.ARCES_SEASONAL = ").rstrip(";\n"))
        seasonal_source = json.loads((root / "data/seasonal/ontario.source.json").read_bytes())
        self.assertEqual(seasonal_source["monthly_sha256"], grid["monthly_sha256"])
        self.assertEqual(len(reports), 3)
        for report in reports:
            source = root / f"examples/station-validation/ahccd-{report['station_id']}.json"
            digest = hashlib.sha256(source.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
            self.assertEqual(report["station_snapshot_hash"], digest)
            self.assertEqual(report["arces_monthly_sha256"], seasonal_source["historical_monthly_sha256"])
            months = json.loads(source.read_bytes())["monthly"]
            cell = next(item for item in grid["cells"] if item["id"] == report["grid_id"])
            paired = []
            for row in report["rows"]:
                year = row["year"]
                values = [months.get(f"{year}-{month:02d}") for month in range(1, 13)]
                value = cell["seasons"]["annual"][grid["years"].index(year)]
                self.assertAlmostEqual(row["grid_c"], value, places=12)
                if any(item is None for item in values):
                    self.assertIsNone(row["station_c"])
                else:
                    days = [monthrange(year, month)[1] for month in range(1, 13)]
                    expected = sum(month_value * n for month_value, n in zip(values, days)) / sum(days)
                    self.assertAlmostEqual(row["station_c"], expected, places=12)
                    paired.append(value - expected)
            self.assertEqual(len(paired), report["sample"]["paired_years"])
            self.assertAlmostEqual(sum(paired) / len(paired), report["sample"]["mean_bias_c"])
            self.assertAlmostEqual(math.sqrt(sum(value ** 2 for value in paired) / len(paired)), report["sample"]["rmse_c"])


if __name__ == "__main__":
    unittest.main()
