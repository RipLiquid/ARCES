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


if __name__ == "__main__":
    unittest.main()
