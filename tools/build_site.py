"""Build a publication-only ARCES directory; never publish the repository root.

Uses an explicit file allowlist. Output must be new or empty so stale files cannot
survive from an earlier build. This command prepares files; it does not deploy.
"""
import argparse
import base64
import hashlib
from html import escape
import json
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
CSP = ("default-src 'none'; script-src 'self'; script-src-attr 'none'; "
       "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
       "font-src 'self'; connect-src 'none'; object-src 'none'; "
       "base-uri 'none'; form-action 'none'; frame-src 'none'; worker-src 'none'")
SECURITY_HEADERS = {
    "Content-Security-Policy": CSP + "; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000",
}
PUBLISH_FILES = (
    "explorer/index.html", "explorer/case-study.html", "explorer/styles.css",
    "explorer/site.css", "explorer/site.js", "explorer/github-mark.svg",
    "explorer/compare.html", "explorer/research.css", "explorer/compare-core.js",
    "explorer/compare-chart.js", "explorer/compare.js",
    "explorer/canada-regions.html", "explorer/canada-regions.css", "explorer/canada-regions.js",
    "explorer/canada-regions-core.js", "explorer/canada-grid-data.js", "docs/CANADA_REGIONS.md",
    "explorer/canada.html", "explorer/canada.css", "explorer/canada.js", "explorer/canada-data.js", "docs/CANADA.md",
    "explorer/regions.html", "explorer/regions.css", "explorer/regions-core.js", "explorer/regions.js", "docs/REGION_RESEARCH.md",
    "explorer/seasonal.html", "explorer/seasonal.js", "explorer/seasonal-core.js",
    "explorer/seasonal-data.js", "docs/SEASONAL.md", "data/seasonal/ontario.source.json",
    "explorer/station-validation.html", "explorer/station-validation.js",
    "explorer/station-data.js", "docs/STATION_VALIDATION.md",
    "explorer/heat.html", "explorer/heat.js", "explorer/heat-core.js",
    "explorer/heat-data.js", "docs/HEAT.md",
    "examples/station-validation/README.md", "examples/station-validation/ahccd-6158731.json",
    "examples/station-validation/ahccd-6105978.json", "examples/station-validation/ahccd-6048268.json",
    "explorer/case-study.css", "explorer/app.js", "explorer/core.js",
    "explorer/case-study.js", "explorer/icon.svg", "explorer/data.js",
    "explorer/basemap.js", "explorer/vendor/leaflet.js",
    "explorer/vendor/leaflet.css", "explorer/vendor/LEAFLET-LICENSE.txt",
    "explorer/vendor/manifest.json", "LICENSE",
    "docs/EXPLORER.md", "docs/ARCGIS_PRO.md", "docs/METHODS.md", "docs/REGIONAL.md", "docs/VALIDATION.md",
    "data/boundaries/README.md", "data/boundaries/ontario.geojson",
    "data/boundaries/ontario.source.json",
) + tuple("examples/ontario-1995-2024/" + name for name in (
    "README.md", "annual.csv", "boundary.geojson", "boundary.source.json",
    "cells.geojson", "gaps.csv", "regional-trend.svg", "regional.csv",
    "regional.json", "report.html",
))
GENERATED_FILES = ("index.html", "404.html", "_headers", "site-manifest.json")


def protected_html(text):
    """Add an early meta policy without altering the preserved source report."""
    meta = ('<meta http-equiv="Content-Security-Policy" content="' + escape(CSP, quote=True) + '">'
            '<meta name="referrer" content="no-referrer">')
    # The legacy saved report has no explicit head element, but has a charset.
    charset = re.compile(r'<meta\s+charset=[^>]+>', re.I)
    if charset.search(text):
        return charset.sub(lambda match: match.group(0) + meta, text, count=1)
    raise ValueError("Publishable HTML must declare its encoding")


def build(output, source_root=ROOT, base_path="/"):
    if not re.fullmatch(r"/(?:[A-Za-z0-9_.-]+/)*", base_path) or any(part in (".", "..") for part in base_path.split("/")):
        raise ValueError("Base path must be an absolute, trailing-slash project path")
    output = Path(output)
    if output.is_symlink() or output.exists() and (not output.is_dir() or any(output.iterdir())):
        raise ValueError("Output must be a new or empty directory; choose a fresh path.")
    root = Path(source_root).resolve()
    # Validate all source paths before writing any files.
    for name in PUBLISH_FILES:
        source = root / name
        source.resolve().relative_to(root)
        if not source.is_file() or any(part.is_symlink() for part in [source, *source.parents] if part != root):
            raise ValueError("Missing or symlinked publish source: " + name)
    output.mkdir(parents=True, exist_ok=True)
    for name in PUBLISH_FILES:
        source, target = root / name, output / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if name.endswith(".html"):
            target.write_text(protected_html(source.read_text(encoding="utf-8")), encoding="utf-8", newline="\n")
        else:
            shutil.copyfile(source, target)
    # Integrity hashes are applied only to the HTTP publication bundle. Offline
    # file:// opening remains compatible in the source explorer directory.
    for name in PUBLISH_FILES:
        if not name.endswith(".html"):
            continue
        target = output / name
        def integrity(match):
            url = match.group("url")
            asset = (target.parent / url).resolve()
            asset.relative_to(output.resolve())
            digest = base64.b64encode(hashlib.sha384(asset.read_bytes()).digest()).decode()
            return match.group(0)[:-1] + f' integrity="sha384-{digest}">'
        text = target.read_text(encoding="utf-8")
        # Only script sources; stylesheets are also local but some legacy reports
        # use inline CSS, which is the explicit style-only CSP exception.
        text = re.sub(r'<script\b[^>]*\bsrc="(?P<url>[^"]+)"[^>]*>', integrity, text)
        target.write_text(text, encoding="utf-8", newline="\n")
    shell = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title>{redirect}</head><body><h1>{title}</h1><p><a href="{link}">{label}</a></p></body></html>'
    (output / "index.html").write_text(protected_html(shell.format(title="ARCES Climate Explorer", redirect='<meta http-equiv="refresh" content="0;url=explorer/index.html">', link="explorer/index.html", label="Open the explorer")), encoding="utf-8")
    (output / "404.html").write_text(protected_html(shell.format(title="Page not found", redirect="", link=base_path+"explorer/index.html", label="Open the explorer")), encoding="utf-8")
    headers = "/*\n" + "".join(f"  {key}: {value}\n" for key, value in SECURITY_HEADERS.items())
    headers += "  ! Access-Control-Allow-Origin\n"
    (output / "_headers").write_text(headers, encoding="utf-8", newline="\n")
    files = {str(path.relative_to(output)).replace("\\", "/"): hashlib.sha256(path.read_bytes()).hexdigest()
             for path in sorted(output.rglob("*")) if path.is_file()}
    manifest = {"schema_version": 1, "base_path": base_path, "publication": "static public Ontario data only", "files": files}
    (output / "site-manifest.json").write_text(json.dumps(manifest, indent=2)+"\n", encoding="utf-8", newline="\n")
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "dist")
    parser.add_argument("--base-path", default="/")
    args = parser.parse_args()
    result = build(args.output, base_path=args.base_path)
    print(f"Prepared {len(result['files']) + 1} allowlisted publication files in {args.output}. Not deployed.")
