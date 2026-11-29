"""Read-only post-deployment checks on a site you own; does not publish anything.

Run against the HTTPS origin hosting the prepared ARCES bundle. Header checks
must pass on the actual host, not just in local preview.
"""
import argparse
import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from build_site import CSP


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class SameOriginRedirect(HTTPRedirectHandler):
    max_redirections = 3

    def __init__(self, origin):
        self.origin = urlsplit(origin)

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if target.scheme != "https" or target.netloc != self.origin.netloc or target.username or target.password:
            raise ValueError("Refused cross-origin or insecure redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def check(url, output=None):
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path not in ("", "/"):
        raise ValueError("Supply your site's HTTPS origin, without credentials, path, query or fragment")
    origin = url.rstrip("/") + "/"
    opener = build_opener(SameOriginRedirect(origin))
    results = []
    for path in ("explorer/index.html", "explorer/case-study.html"):
        with opener.open(Request(urljoin(origin,path),headers={"User-Agent":"ARCES-publication-check"}),timeout=20) as response:
            headers = response.headers
            if response.status != 200:
                raise ValueError("Expected a successful HTML document at " + path)
            if headers.get("Content-Security-Policy") != CSP + "; frame-ancestors 'none'":
                raise ValueError("Expected enforced CSP missing at " + path)
            for name, value in (("X-Content-Type-Options","nosniff"),("X-Frame-Options","DENY"),("Referrer-Policy","no-referrer"),("Cross-Origin-Opener-Policy","same-origin"),("Cross-Origin-Resource-Policy","same-origin")):
                if headers.get(name) != value:
                    raise ValueError("Missing security header " + name)
            if "max-age=" not in headers.get("Strict-Transport-Security",""):
                raise ValueError("HSTS missing")
            if "camera=()" not in headers.get("Permissions-Policy","") or "geolocation=()" not in headers.get("Permissions-Policy",""):
                raise ValueError("Expected Permissions-Policy missing")
            results.append({"path":path,"status":response.status})
    for path in (".env", ".git/config", "admin", "src/main.cpp", "data/raw/"):
        try:
            response = build_opener(NoRedirect()).open(urljoin(origin,path),timeout=20)
        except HTTPError as error:
            if error.code not in (403,404):
                raise ValueError(f"Unexpected response for {path}: {error.code}") from error
            results.append({"path":path,"status":error.code})
        else:
            response.close()
            raise ValueError("Sensitive/unknown path unexpectedly returned success: " + path)
    report={"origin":origin,"checks":results,"scope":"HTTPS response headers and selected sensitive paths; not an exhaustive penetration test"}
    if output:
        Path(output).write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print("Verified live HTTPS headers and selected sensitive paths at",origin)
    return report


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin")
    parser.add_argument("--report",type=Path)
    args=parser.parse_args()
    check(args.origin,args.report)
