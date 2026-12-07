"""Rebuild the public ECCC daily-station window used by Heat Extremes."""

import argparse
from datetime import date
from pathlib import Path

from build_explorer import serialize
from eccc import ATTRIBUTION, LICENSE_URL, coordinates, request_collection, temperature


YEARS = range(2020, 2025)
STATIONS = {"6158731": "Toronto Pearson", "6105978": "Ottawa CDA RCS", "6048262": "Thunder Bay"}


def package():
    sites = []
    urls = []
    for station, label in STATIONS.items():
        daily = {}
        point = None
        for year in YEARS:
            url, records = request_collection("climate-daily", {
                "CLIMATE_IDENTIFIER": station, "datetime": f"{year:04d}-01-01/{year:04d}-12-31",
            })
            urls.append(url)
            for record in records:
                properties = record["properties"]
                if properties["CLIMATE_IDENTIFIER"] != station:
                    raise ValueError("Daily station identity disagrees")
                day = date.fromisoformat(properties["LOCAL_DATE"][:10])
                if day.year != year or day.isoformat() in daily:
                    raise ValueError("Unexpected or duplicate ECCC station date")
                candidate = coordinates(record)
                if point is not None and candidate != point:
                    raise ValueError("Daily station coordinates changed within the sample")
                point = candidate
                daily[day.isoformat()] = temperature(properties["MAX_TEMPERATURE"])
        if point is None:
            raise ValueError(f"No observations for station {station}")
        sites.append({"id": station, "name": label, "lat": point[0], "lon": point[1],
                      "daily": dict(sorted(daily.items()))})
    return {
        "schema_version": 1, "years": list(YEARS), "sites": sites,
        "source": {"kind": "station_daily", "name": "ECCC historical daily station observations",
                   "day_definition": "Station local date", "attribution": ATTRIBUTION,
                   "license_url": LICENSE_URL, "queries": urls},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    with args.output.open("x", encoding="utf-8", newline="\n") as stream:
        stream.write("window.ARCES_HEAT = " + serialize(package()) + ";\n")


if __name__ == "__main__":
    main()
