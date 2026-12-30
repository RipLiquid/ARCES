"""Package the verified native POWER annual data for offline rectangular regions."""
import argparse
import base64
import hashlib
import json
from pathlib import Path

import numpy as np
from build_canada import climate, YEARS, POWER


def build(cache, province_package):
    lat, lon, values, hashes, attrs = climate(cache)
    province = json.loads(province_package.read_text(encoding="utf-8").removeprefix(
        "window.ARCES_CANADA = ").strip().removesuffix(";"))
    if hashes != province["source"]["power_sha256"]:
        raise ValueError("POWER input differs from the provincial package")
    if lat.tolist() != province["latitudes"] or lon.tolist() != province["longitudes"]:
        raise ValueError("POWER coordinates differ from the provincial package")
    variables = {}
    for name, array in values.items():
        # Cell-major layout, 30 consecutive years for each cell. Preserve source
        # float32 values exactly, with IEEE NaN representing unavailable values.
        packed = np.ascontiguousarray(array.transpose(1, 2, 0), dtype="<f4")
        if not np.array_equal(packed, array.transpose(1, 2, 0), equal_nan=True):
            raise ValueError(f"Unexpected precision loss for {name}")
        raw = packed.tobytes()
        variables[name] = {"data": base64.b64encode(raw).decode("ascii"),
                           "sha256": hashlib.sha256(raw).hexdigest(),
                           "valid_min": attrs[name]["valid_min"],
                           "valid_max": attrs[name]["valid_max"]}
    return {"schema_version": 1, "encoding": "base64-float32-le-cell-major",
            "years": YEARS, "latitudes": lat.tolist(), "longitudes": lon.tolist(),
            "variables": variables, "source": {"power": POWER, "power_sha256": hashes}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--province-package", type=Path, default=Path("explorer/canada-data.js"))
    args = parser.parse_args()
    data = build(args.cache, args.province_package)
    args.output.write_text("window.ARCES_CANADA_GRID = " +
                           json.dumps(data, separators=(",", ":"), allow_nan=False, sort_keys=True) +
                           ";\n", encoding="utf-8", newline="\n")
