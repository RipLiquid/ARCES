"""Bounded, anonymous ECCC GeoMet queries for public climate records."""

from datetime import date
import json
import math
import re
from urllib.parse import urlencode, urlsplit
from urllib.request import urlopen


HOST = "api.weather.gc.ca"
COLLECTIONS = {"ahccd-monthly", "climate-daily"}
LICENSE_URL = "https://eccc-msc.github.io/open-data/licence/readme_en/"
ATTRIBUTION = "Data Source: Environment and Climate Change Canada"


def station_code(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9A-Z]{7}", value):
        raise ValueError("Expected a seven-character ECCC climate station ID")
    return value


def request_collection(collection, parameters):
    if collection not in COLLECTIONS:
        raise ValueError("Unsupported ECCC climate collection")
    query = urlencode({"f": "json", "limit": 1000, **parameters})
    url = f"https://{HOST}/collections/{collection}/items?{query}"
    with urlopen(url, timeout=25) as response:
        origin = urlsplit(response.geturl())
        if origin.scheme != "https" or origin.netloc != HOST:
            raise ValueError("Unexpected ECCC response origin")
        raw = response.read(8 * 1024 * 1024 + 1)
    if len(raw) > 8 * 1024 * 1024:
        raise ValueError("ECCC response exceeded 8 MiB")
    data = json.loads(raw)
    if not isinstance(data.get("features"), list) or data.get("numberMatched") != len(data["features"]):
        raise ValueError("The ECCC query did not return all records. Choose a shorter period.")
    return url, data["features"]


def coordinates(feature):
    geometry = feature["geometry"]
    if geometry["type"] != "Point":
        raise ValueError("Expected an ECCC station point")
    lon, lat = (float(value) for value in geometry["coordinates"])
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("Invalid station coordinates")
    return lat, lon


def temperature(value):
    if value is not None and (type(value) not in (int, float) or not math.isfinite(value) or value < -273.15):
        raise ValueError("Invalid ECCC temperature")
    return value


def read_ahccd(features, station):
    point = None
    monthly = {}
    for feature in features:
        props = feature["properties"]
        if props["station_id__id_station"] != station or props["temp_mean_units__temp_moyenne_unites"] != "C":
            raise ValueError("Station identity or temperature units disagree")
        observed = props["date"]
        if not re.fullmatch(r"[0-9]{4}-[0-9]{2}", observed):
            raise ValueError("Invalid ECCC month")
        date.fromisoformat(observed + "-01")
        if observed in monthly:
            raise ValueError("Duplicate ECCC station month")
        location = coordinates(feature)
        if point is not None and point != location:
            raise ValueError("ECCC station coordinates changed within the query")
        point = location
        raw = props["temp_mean__temp_moyenne"]
        monthly[observed] = None if raw in (-9999, -9999.9) else temperature(raw)
    if point is None:
        raise ValueError(f"No AHCCD monthly observations for station {station}")
    return {"station_id": station, "latitude": point[0], "longitude": point[1], "monthly": dict(sorted(monthly.items()))}


def fetch_ahccd(station, start, end):
    url, features = request_collection("ahccd-monthly", {
        "station_id__id_station": station_code(station),
        "datetime": f"{start:04d}-01-01/{end:04d}-12-31",
    })
    return read_ahccd(features, station) | {
        "schema_version": 1, "source_url": url, "attribution": ATTRIBUTION, "license_url": LICENSE_URL,
    }
