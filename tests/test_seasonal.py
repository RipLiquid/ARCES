import sys
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from build_seasonal import period_means


class SeasonTests(unittest.TestCase):
    def test_winter_uses_prior_december_and_leap_days(self):
        result = period_means({"monthly": {(1999, 12): 4, (2000, 1): 0, (2000, 2): 2}}, [1999, 2000])
        self.assertEqual(result["winter"][0], None)
        self.assertAlmostEqual(result["winter"][1], (4 * 31 + 2 * 29) / 91)
        self.assertEqual(result["annual"], [None, None])

    def test_missing_month_does_not_fill_a_season(self):
        result = period_means({"monthly": {(2024, 6): 0, (2024, 7): None, (2024, 8): 30}}, [2024])
        self.assertEqual(result["summer"], [None])


if __name__ == "__main__":
    unittest.main()
