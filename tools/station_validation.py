"""Compare ECCC observations and ARCES temperatures over common complete years."""

from calendar import monthrange
import math
import re

from eccc import temperature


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
