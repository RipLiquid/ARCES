"""Package existing ARCES regional exports for an offline browser explorer.

No climate statistics are recalculated. Missing/incomplete annual values remain
null. Run from any directory; default paths are relative to this repository.
"""
import argparse
import csv
import hashlib
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PREFIX = "window.ARCES_DATA = "


def require(condition, message):
    if not condition:
        raise ValueError(message)


def number(value, label, optional=False):
    if optional and value in (None, ""):
        return None
    result = float(value)
    require(math.isfinite(result), "Non-finite " + label)
    return result


def validate_json_tree(value, depth=0):
    if depth > 32:
        raise ValueError("JSON nesting is too deep")
    if isinstance(value, dict):
        for key, item in value.items():
            require(key not in ("__proto__", "constructor", "prototype"), "Unsafe JSON property")
            validate_json_tree(item, depth + 1)
    elif isinstance(value, list):
        for item in value:
            validate_json_tree(item, depth + 1)
    elif isinstance(value, float):
        require(math.isfinite(value), "Non-finite JSON value")


def serialize(data):
    validate_json_tree(data)
    # Encode markup delimiters too, so data remains inert if reused in an HTML
    # context later. The website currently loads this as a separate local script.
    return json.dumps(data, ensure_ascii=True, separators=(",", ":"), allow_nan=False).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def package(source):
    def read_json(name):
        return json.loads((source / name).read_text(encoding="utf-8"))

    def read_csv(name):
        with (source / name).open(encoding="utf-8-sig", newline="") as stream:
            return list(csv.DictReader(stream))

    metadata = read_json("regional.json")
    require(metadata["schema_version"] == 1, "Unsupported regional schema")
    require(metadata["variable"] == "T2M", "Explorer requires T2M")
    first, last = int(metadata["start_month"][:4]), int(metadata["end_month"][:4])
    require(1583 <= first <= last <= 9999, "Invalid year range")
    years = list(range(first, last + 1))
    cells = {}
    for row in read_csv("regional.csv"):
        key = row["cell_id"]
        require(re.fullmatch(r"[0-9]+_[0-9]+", key) is not None and key not in cells, "Invalid or duplicate cell ID")
        lat = number(row["latitude"], "latitude")
        lon = number(row["longitude"], "longitude")
        require(-90 <= lat <= 90 and -180 <= lon <= 180, "Invalid coordinate")
        fitted = row["status"] == "ok"
        cell = {
            "id": key, "lat": lat, "lon": lon,
            "status": row["status"], "reason": row["reason"],
            "completeYears": int(row["complete_years"]),
            "observedMonths": int(row["observed_months"]),
            "absentMonths": int(row["absent_months"]),
            "missingMonths": int(row["missing_value_months"]),
            "lag": int(row["hac_lag_calendar_years"]) if fitted else None,
            "slope": number(row["slope_c_per_decade"], "slope", not fitted),
            "lower": number(row["ci95_lower_c_per_decade"], "lower interval", not fitted),
            "upper": number(row["ci95_upper_c_per_decade"], "upper interval", not fitted),
            "p": number(row["approximate_p_value"], "p-value", not fitted),
            "annual": [None] * len(years),
        }
        if fitted:
            require(cell["lower"] <= cell["slope"] <= cell["upper"], "Invalid interval")
        require(0 <= cell["completeYears"] <= len(years), "Invalid complete-year count")
        cells[key] = cell
    require(len(cells) == metadata["selected_cells"] > 0, "Selected-cell count disagrees")
    seen = set()
    for row in read_csv("annual.csv"):
        key, year = row["cell_id"], int(row["year"])
        require(key in cells and first <= year <= last, "Unknown annual cell/year")
        require((key, year) not in seen, "Duplicate annual cell/year")
        seen.add((key, year))
        cell = cells[key]
        require(float(row["latitude"]) == cell["lat"] and float(row["longitude"]) == cell["lon"], "Annual coordinates disagree")
        require(row["complete"] in ("true", "false"), "Invalid complete-year flag")
        if row["complete"] == "true":
            require(int(row["valid_months"]) == 12, "Complete year requires 12 months")
            cell["annual"][year - first] = number(row["annual_mean_c"], "annual mean")
    for cell in cells.values():
        require(sum(value is not None for value in cell["annual"]) == cell["completeYears"], "Complete-year count disagrees")
    boundary = read_json("boundary.geojson")
    attribution = read_json("boundary.source.json")
    # CSV/JSON text may be checked out with CRLF on Windows. Canonical LF hashes
    # keep a deterministic package across hosts; the provenance boundary remains
    # byte-exact (it is marked -text in .gitattributes).
    hashes = {}
    for name in ("regional.csv", "annual.csv", "regional.json", "boundary.geojson", "boundary.source.json"):
        raw = (source / name).read_bytes()
        hashes[name] = hashlib.sha256(raw if name.endswith(".geojson") else raw.replace(b"\r\n", b"\n")).hexdigest()
    data = {"schemaVersion": 1, "years": years, "metadata": metadata,
            "cells": list(cells.values()), "boundary": boundary,
            "attribution": attribution, "sourceHashes": hashes}
    validate_json_tree(data)
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT / "examples/ontario-1995-2024")
    parser.add_argument("--output", type=Path, default=ROOT / "explorer/data.js")
    args = parser.parse_args()
    data = package(args.input)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    content = serialize(data)
    args.output.write_text(PREFIX + content + ";\n", encoding="utf-8", newline="\n")
    print(f"Packaged {len(data['cells'])} cells, {len(data['years'])} years into {args.output}")


if __name__ == "__main__":
    main()
