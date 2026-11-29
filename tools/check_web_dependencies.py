"""Query OSV for the one bundled browser runtime dependency (no user data sent)."""
import argparse
import datetime
import json
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def check(output=None):
    manifest = json.loads((ROOT / "explorer/vendor/manifest.json").read_text(encoding="utf-8"))
    # Bind this query to the exact distribution verified by the integrity tests.
    expected = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
    if not any(source["url"] == expected for source in manifest["sources"]):
        raise ValueError("Update the advisory query to match the bundled dependency")
    query = {"package": {"ecosystem": "npm", "name": "leaflet"}, "version": "1.9.4"}
    request = Request("https://api.osv.dev/v1/query", data=json.dumps(query).encode(), headers={"Content-Type": "application/json", "User-Agent": "ARCES-dependency-check"})
    with urlopen(request, timeout=30) as response:
        result = json.load(response)
    if result.get("next_page_token"):
        raise ValueError("Advisory query was paginated; review all results before publishing")
    ids = [v["id"] for v in result.get("vulns", []) if not v.get("withdrawn")]
    report = {"checked_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(), "query": query, "advisory_ids": ids}
    if output:
        Path(output).write_text(json.dumps(report, indent=2)+"\n", encoding="utf-8")
    if ids:
        raise ValueError("Published advisories affect bundled Leaflet: " + ", ".join(ids))
    print("OSV: no published matching advisories for leaflet 1.9.4 at check time.")
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", type=Path)
    check(parser.parse_args().report)
