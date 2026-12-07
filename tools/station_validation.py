"""Compare ECCC observations and ARCES temperatures over common complete years."""

import argparse
from calendar import monthrange
import csv
import hashlib
import json
import math
from pathlib import Path
import re

from build_seasonal import read_monthly
from eccc import ATTRIBUTION, LICENSE_URL, fetch_ahccd, station_code, temperature


def distance_km(left, right):
    lat_a, lon_a = map(math.radians, left)
    lat_b, lon_b = map(math.radians, right)
    haversine = (math.sin((lat_b - lat_a) / 2) ** 2
                 + math.cos(lat_a) * math.cos(lat_b) * math.sin((lon_b - lon_a) / 2) ** 2)
    return 6371.0 * 2 * math.asin(math.sqrt(min(1, max(0, haversine))))


def select_cell(cells, station, wanted=None):
    point = float(station["latitude"]), float(station["longitude"])
    if not (-90 <= point[0] <= 90 and -180 <= point[1] <= 180):
        raise ValueError("Invalid station coordinates")
    eligible = [cell for cell in cells if wanted is None or cell["id"] == wanted]
    if not eligible:
        raise ValueError("The requested grid centre is absent from the export")
    cell = min(eligible, key=lambda item: distance_km(point, (item["lat"], item["lon"])))
    return cell, distance_km(point, (cell["lat"], cell["lon"]))


def annual_values(monthly, years):
    result = {}
    for year in years:
        values = [temperature(monthly.get((year, month))) for month in range(1, 13)]
        if any(value is None for value in values):
            result[year] = None
        else:
            weights = [monthrange(year, month)[1] for month in range(1, 13)]
            result[year] = math.fsum(value * days for value, days in zip(values, weights)) / sum(weights)
    return result


def evaluate(cells, station, first, last, wanted=None):
    years = range(first, last + 1)
    cell, distance = select_cell(cells, station, wanted)
    observed_months = {}
    for label, value in station["monthly"].items():
        if not re.fullmatch(r"[0-9]{4}-(0[1-9]|1[0-2])", label):
            raise ValueError("Invalid observation month")
        year, month = map(int, label.split("-"))
        observed_months[year, month] = temperature(value)
    observed = annual_values(observed_months, years)
    grid = annual_values(cell["monthly"], years)
    rows = []
    for year in years:
        station_c, grid_c = observed[year], grid[year]
        rows.append({
            "year": year, "station_c": station_c, "grid_c": grid_c,
            "grid_minus_station_c": None if station_c is None or grid_c is None else grid_c - station_c,
        })
    differences = [row["grid_minus_station_c"] for row in rows if row["grid_minus_station_c"] is not None]
    summary = {
        "requested_years": len(years),
        "paired_years": len(differences),
        "mean_bias_c": math.fsum(differences) / len(differences) if differences else None,
        "mae_c": math.fsum(abs(value) for value in differences) / len(differences) if differences else None,
        "rmse_c": math.sqrt(math.fsum(value ** 2 for value in differences) / len(differences)) if differences else None,
    }
    return {
        "schema_version": 1, "station_id": station["station_id"], "station_lat": station["latitude"],
        "station_lon": station["longitude"], "station_source": station["source_url"],
        "grid_id": cell["id"], "grid_lat": cell["lat"], "grid_lon": cell["lon"],
        "distance_km": distance, "sample": summary, "rows": rows,
    }


def write_reports(result, destination):
    destination.mkdir(parents=True, exist_ok=False)
    with (destination / "station-validation.csv").open("x", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(result["rows"][0]))
        writer.writeheader()
        writer.writerows(result["rows"])
    (destination / "station-validation.json").write_text(
        json.dumps(result, indent=2, allow_nan=False) + "\n", encoding="utf-8", newline="\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("monthly_csv", type=Path, help="Regional or point ARCES monthly export")
    origin = parser.add_mutually_exclusive_group(required=True)
    origin.add_argument("--station", help="ECCC station ID (queries the public AHCCD API)")
    origin.add_argument("--snapshot", type=Path, help="Previously downloaded AHCCD station JSON")
    parser.add_argument("--from-year", type=int, required=True)
    parser.add_argument("--to-year", type=int, required=True)
    parser.add_argument("--cell", help="Use this exact ARCES grid ID")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not 1583 <= args.from_year <= args.to_year <= 9999 or args.to_year - args.from_year >= 80:
        parser.error("Choose an ordered year range of up to 80 years")
    if args.output.exists():
        parser.error("Choose a new output directory")
    cells = read_monthly(args.monthly_csv)
    if args.snapshot:
        station = json.loads(args.snapshot.read_text(encoding="utf-8-sig"))
        if station.get("schema_version") != 1:
            parser.error("Unsupported AHCCD snapshot")
        station_code(station["station_id"])
    else:
        station = fetch_ahccd(args.station.upper(), args.from_year, args.to_year)
    report = evaluate(cells, station, args.from_year, args.to_year, args.cell) | {
        "arces_monthly_sha256": hashlib.sha256(args.monthly_csv.read_bytes().replace(b"\r\n", b"\n")).hexdigest(),
        "arces_source_doi": "10.5067/AP1B0BA5PD2K", "attribution": ATTRIBUTION, "license_url": LICENSE_URL,
    }
    write_reports(report, args.output)
    (args.output / "station-input.json").write_text(
        json.dumps(station, indent=2, allow_nan=False) + "\n", encoding="utf-8", newline="\n")
    print(f"Paired {report['sample']['paired_years']} / {report['sample']['requested_years']} complete years.")


if __name__ == "__main__":
    main()
