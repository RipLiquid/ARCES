"""Package the tested Windows CLI and its dependency notices."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import zipfile


ROOT = Path(__file__).resolve().parents[1]


def package(executable, installed, output):
    version = json.loads((ROOT / "vcpkg.json").read_bytes())["version-string"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Expected a stable x.y.z version in vcpkg.json")
    reported = subprocess.check_output([str(executable.resolve()), "--version"], text=True).strip()
    if reported != f"ARCES {version}":
        raise ValueError("Executable version does not match vcpkg.json")

    notices = sorted(installed.glob("share/*/copyright"))
    if not notices:
        raise ValueError("The static vcpkg triplet is missing its dependency notices")

    output.mkdir(parents=True, exist_ok=True)
    archive = output / f"ARCES-v{version}-windows-x64.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        bundle.write(executable, "arces.exe")
        bundle.write(ROOT / "LICENSE", "LICENSE")
        for notice in notices:
            bundle.write(notice, f"third-party/{notice.parent.name}.txt")
    checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
    archive.with_suffix(".zip.sha256").write_text(f"{checksum}  {archive.name}\n", encoding="ascii", newline="\n")
    return archive


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("executable", type=Path)
    parser.add_argument("installed_triplet", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    print(package(args.executable, args.installed_triplet, args.output))
