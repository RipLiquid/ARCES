"""Offline checks on the exact publication bundle; not a complete penetration test."""
import argparse
import base64
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit
import xml.etree.ElementTree as ET
from build_site import CSP, PUBLISH_FILES, GENERATED_FILES, SECURITY_HEADERS
from build_explorer import validate_json_tree


def require(ok, message):
    if not ok:
        raise ValueError(message)


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.policy = None
        self.links = []
        self.scripts = []
        self.active_script = False

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        require(not any(key.lower().startswith("on") for key in attrs), "Inline event handler")
        if tag == "meta" and attrs.get("http-equiv", "").lower() == "content-security-policy":
            self.policy = attrs.get("content")
        if tag == "script":
            require(self.policy == CSP, "Script before enforced CSP")
            require(attrs.get("src"), "Inline script")
            require(attrs.get("integrity", "").startswith("sha384-"), "Script missing integrity")
            self.scripts.append((attrs["src"], attrs["integrity"]))
            self.active_script = True
        require(tag not in ("iframe", "object", "embed", "base"), "Unexpected active/embed element")
        for key in ("src", "href", "action"):
            if attrs.get(key):
                target = attrs[key]
                parsed = urlsplit(target)
                require(parsed.scheme in ("", "https") and not target.startswith("//"), "Unsafe link/resource protocol")
                if key == "src":
                    require(not parsed.scheme and not parsed.netloc, "Remote runtime resource")
                self.links.append(target)
        if attrs.get("target") == "_blank":
            require({"noopener", "noreferrer"}.issubset(set(attrs.get("rel", "").split())), "Unsafe new-tab link")

    def handle_data(self, text):
        require(not self.active_script or not text.strip(), "Inline script body")

    def handle_endtag(self, tag):
        if tag == "script":
            self.active_script = False


DATA_SCRIPTS = {
    "canada-data.js": "ARCES_CANADA",
    "canada-grid-data.js": "ARCES_CANADA_GRID",
    "data.js": "ARCES_DATA",
    "basemap.js": "ARCES_BASEMAP",
    "seasonal-data.js": "ARCES_SEASONAL",
    "station-data.js": "ARCES_STATIONS",
    "heat-data.js": "ARCES_HEAT",
}

ACTIVE_SINK = re.compile(
    r"\b(?:eval|fetch|XMLHttpRequest|WebSocket|EventSource|Worker|SharedWorker)\s*\("
    r"|new\s+Function\b|\.(?:innerHTML|outerHTML|insertAdjacentHTML|sendBeacon)\b"
    r"|document\.write(?:ln)?\s*\("
)


def check_browser_script(path):
    content = path.read_text(encoding="utf-8")
    namespace = DATA_SCRIPTS.get(path.name)
    if namespace is None:
        require(not ACTIVE_SINK.search(content), "Unexpected dangerous DOM or network API: " + path.name)
        return

    prefix = "window." + namespace + " = "
    require(content.startswith(prefix) and content.endswith(";\n"), "Unexpected data assignment: " + path.name)
    raw = content[len(prefix):-2]
    require(not re.search(r"[<>&]", raw), "Unescaped markup delimiter in browser data")
    data = json.loads(raw, parse_constant=lambda value: float("nan"))
    require(isinstance(data, dict), "Expected a data object: " + path.name)
    validate_json_tree(data)


def check(root):
    root = Path(root).resolve()
    expected = set(PUBLISH_FILES) | set(GENERATED_FILES)
    actual = {path.relative_to(root).as_posix() for path in root.rglob("*") if path.is_file()}
    require(actual == expected, "Publication file set differs from explicit allowlist: " + str(sorted(actual ^ expected)))
    require(not any(path.is_symlink() for path in root.rglob("*")), "Symlink in publication")
    manifest = json.loads((root / "site-manifest.json").read_text(encoding="utf-8"))
    require(set(manifest["files"]) == expected - {"site-manifest.json"}, "Unexpected manifest entries")
    for name, digest in manifest["files"].items():
        require(hashlib.sha256((root / name).read_bytes()).hexdigest() == digest, "Manifest hash mismatch: " + name)
    headers = (root / "_headers").read_text(encoding="utf-8")
    for name, value in SECURITY_HEADERS.items():
        require(f"  {name}: {value}\n" in headers, "Missing security header: " + name)
    require("! Access-Control-Allow-Origin" in headers, "Remove host's default wildcard CORS header")
    for path in root.rglob("*.html"):
        page = Page()
        page.feed(path.read_text(encoding="utf-8"))
        require(page.policy == CSP, "HTML missing enforced meta CSP")
        for target in page.links:
            parsed = urlsplit(target)
            if not parsed.scheme and parsed.path:
                if parsed.path.startswith("/"):
                    base_path = manifest.get("base_path", "/")
                    require(parsed.path.startswith(base_path), "Link escapes the project base path")
                    dest = root / unquote(parsed.path[len(base_path):])
                else:
                    dest = path.parent / unquote(parsed.path)
                dest.resolve().relative_to(root)
                require(dest.is_file(), "Missing local target: " + target)
        for target, integrity in page.scripts:
            digest = base64.b64encode(hashlib.sha384((path.parent / target).read_bytes()).digest()).decode()
            require(integrity == "sha384-" + digest, "Script integrity mismatch")
    for path in root.rglob("*.svg"):
        tree = ET.fromstring(path.read_bytes())
        for element in tree.iter():
            name = element.tag.split("}")[-1].lower()
            require(name not in ("script", "foreignobject", "iframe", "image"), "Active SVG content")
            for key, value in element.attrib.items():
                local = key.split("}")[-1].lower()
                require(not local.startswith("on"), "SVG event handler")
                if local == "href":
                    require(value.startswith("#"), "External SVG reference")
    for script in (root / "explorer").glob("*.js"):
        check_browser_script(script)
    return len(actual)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    print(f"Verified {check(args.directory)} publication files, CSP, headers, integrity, links, SVG and application sinks.")
