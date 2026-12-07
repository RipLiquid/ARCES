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
