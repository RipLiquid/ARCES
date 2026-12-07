"""Read the monthly rows exported by ARCES."""

import argparse
from calendar import monthrange
import csv
from datetime import datetime
import hashlib
import math
from pathlib import Path
import re
from build_explorer import serialize


MONTHS = frozenset({"valid", "missing_value", "outside_valid_range", "invalid_temperature"})
FIELDS = {"timestamp", "latitude", "longitude", "temperature_c", "status"}


def read_monthly(path):
    cells = {}
    with path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source)
        if not FIELDS.issubset(rows.fieldnames or []):
            raise ValueError("Expected an ARCES monthly CSV with " + ", ".join(sorted(FIELDS)))
        for line, row in enumerate(rows, 2):
            try:
                timestamp = datetime.fromisoformat(row["timestamp"])
                if timestamp.tzinfo is not None or not 1583 <= timestamp.year <= 9999:
                    raise ValueError("Unsupported calendar date")
                month = timestamp.year, timestamp.month
                cell_id = row.get("cell_id", "point")
                if not re.fullmatch(r"point|[0-9]{1,12}_[0-9]{1,12}", cell_id):
                    raise ValueError("Invalid cell ID")
                lat, lon = float(row["latitude"]), float(row["longitude"])
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    raise ValueError("Invalid grid coordinates")
                cell = cells.setdefault(cell_id, {"id": cell_id, "lat": lat, "lon": lon, "monthly": {}})
                if (lat, lon) != (cell["lat"], cell["lon"]):
                    raise ValueError("Grid coordinates changed")
                if month in cell["monthly"]:
                    raise ValueError("Duplicate cell/month")
                status = row["status"]
                temperature = float(row["temperature_c"]) if row["temperature_c"] else None
                if status not in MONTHS or (status == "valid") != (temperature is not None):
                    raise ValueError("Temperature and monthly status disagree")
                if temperature is not None and (not math.isfinite(temperature) or temperature < -273.15):
                    raise ValueError("Invalid temperature")
                cell["monthly"][month] = temperature
            except (ValueError, AttributeError, TypeError) as error:
                raise ValueError(f"Invalid monthly record at line {line}: {error}") from error
    if not cells:
        raise ValueError("Monthly CSV contains no observations")
    return list(cells.values())

SEASONS = {
    "annual": tuple(range(1, 13)),
    "winter": (12, 1, 2),
    "spring": (3, 4, 5),
    "summer": (6, 7, 8),
    "fall": (9, 10, 11),
}


def period_means(cell, years):
    result = {}
    for season, month_numbers in SEASONS.items():
        values = []
        for year in years:
            months = [(year - (season == "winter" and month == 12), month) for month in month_numbers]
            temperatures = [cell["monthly"].get(month) for month in months]
            if any(value is None for value in temperatures):
                values.append(None)
                continue
            weights = [monthrange(y, month)[1] for y, month in months]
            values.append(math.fsum(value * days for value, days in zip(temperatures, weights)) / sum(weights))
        result[season] = values
    return result


def package(path, first=None, last=None):
    cells = read_monthly(path)
    all_months = [month for cell in cells for month in cell["monthly"]]
    first = min(all_months)[0] if first is None else first
    last = max(all_months)[0] if last is None else last
    if not 1583 <= first <= last <= 9999 or last - first >= 200:
        raise ValueError("Choose a valid window of up to 200 years")
    if len(cells) > 5000 or len(cells) * (last - first + 1) > 100_000:
        raise ValueError("Choose a smaller dataset for the offline explorer")
    years = list(range(first, last + 1))
    return {
        "schema_version": 1,
        "variable": "T2M",
        "product_doi": "10.5067/AP1B0BA5PD2K",
        "monthly_sha256": hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest(),
        "years": years,
        "cells": [{key: cell[key] for key in ("id", "lat", "lon")} |
                  {"seasons": period_means(cell, years)} for cell in cells],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("monthly_csv", type=Path)
    parser.add_argument("--output", type=Path, required=True, help="New .json or .js file")
    parser.add_argument("--first-year", type=int)
    parser.add_argument("--last-year", type=int)
    args = parser.parse_args()
    if args.output.suffix not in (".json", ".js"):
        parser.error("--output must have a .json or .js extension")
    data = serialize(package(args.monthly_csv, args.first_year, args.last_year))
    with args.output.open("x", encoding="utf-8", newline="\n") as output:
        output.write("window.ARCES_SEASONAL = " + data + ";\n" if args.output.suffix == ".js" else data + "\n")


if __name__ == "__main__":
    main()
