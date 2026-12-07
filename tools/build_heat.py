"""Package an ARCES daily maximum temperature CSV for Heat Extremes."""

import argparse
import csv
from datetime import date
import hashlib
from pathlib import Path
import re

from build_explorer import serialize
from eccc import temperature


LIMIT = 300_000
GridSource = {"kind": "merra2_grid", "name": "NASA MERRA-2 daily grid", "day_definition": "Source UTC date",
              "doi": "10.5067/9SC1VNTWGWV3"}


def grid_package(path):
    sites = {}
    total = 0
    first, last = date.max, date.min
    with path.open(encoding="utf-8-sig", newline="") as stream:
        source = csv.DictReader(stream)
        required = {"cell_id", "date", "latitude", "longitude", "maximum_c", "status"}
        if not required.issubset(source.fieldnames or []):
            raise ValueError("Expected the ARCES heat-export daily CSV")
        for row in source:
            total += 1
            if total > LIMIT:
                raise ValueError("Limit daily packs to 300000 rows. Subset the grid or date range.")
            cell_id = row["cell_id"]
            if not re.fullmatch(r"[0-9]{1,12}_[0-9]{1,12}", cell_id):
                raise ValueError("Invalid daily grid identifier")
            if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", row["date"]):
                raise ValueError("Expected date YYYY-MM-DD")
            day = date.fromisoformat(row["date"])
            first, last = min(day, first), max(day, last)
            lat, lon = float(row["latitude"]), float(row["longitude"])
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError("Invalid daily grid coordinates")
            site = sites.setdefault(cell_id, {"id": cell_id, "name": "Grid " + cell_id, "lat": lat, "lon": lon, "daily": {}})
            if (lat, lon) != (site["lat"], site["lon"]) or row["date"] in site["daily"]:
                raise ValueError("Duplicate cell/day or changed coordinate")
            value = temperature(float(row["maximum_c"])) if row["maximum_c"] else None
            if (row["status"] == "valid") != (value is not None):
                raise ValueError("Daily temperature and status disagree")
            site["daily"][row["date"]] = value
    if not sites or len(sites) > 1000 or first.year < 1583 or last.year - first.year >= 100:
        raise ValueError("Choose between 1 and 1000 grid centres and up to 100 Gregorian years")
    return {
        "schema_version": 1, "source": GridSource, "years": list(range(first.year, last.year + 1)),
        "input_sha256": hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest(),
        "sites": list(sites.values()),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("daily_csv", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    data = grid_package(args.daily_csv)
    with args.output.open("x", encoding="utf-8", newline="\n") as output:
        output.write(serialize(data) + "\n")


if __name__ == "__main__":
    main()
