"""Fetch a pinned official Windows scanner and verify the archive SHA-256."""
import argparse
import hashlib
import io
from pathlib import Path
from urllib.request import Request, urlopen
import zipfile

URL = "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_windows_x64.zip"
SHA256 = "d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e"

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Choose a new output file")
    with urlopen(Request(URL, headers={"User-Agent": "ARCES-security-check"}), timeout=60) as response:
        archive = response.read()
    if hashlib.sha256(archive).hexdigest() != SHA256:
        raise ValueError("Gitleaks archive integrity check failed")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        args.output.write_bytes(bundle.read("gitleaks.exe"))
    print("Verified and installed Gitleaks 8.30.1 at", args.output)
