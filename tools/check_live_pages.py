"""Verify a GitHub Pages project site without claiming custom-header support."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, build_opener
from build_site import CSP, SECURITY_HEADERS
from check_site_security import Page
from check_live_site import SameOriginRedirect, NoRedirect


def check(base, output=None, research=False):
    parsed=urlsplit(base)
    if parsed.scheme!="https" or not parsed.hostname or not parsed.hostname.endswith(".github.io") or parsed.username or parsed.password or parsed.query or parsed.fragment or not parsed.path.endswith("/"):
        raise ValueError("Supply the HTTPS GitHub Pages project URL, including its trailing slash")
    opener=build_opener(SameOriginRedirect(base))
    missing=set()
    verified=[]
    pages = ["index.html", "case-study.html"]
    if research:
        pages += ["compare.html", "seasonal.html", "station-validation.html", "heat.html"]
    for name in pages:
        path = "explorer/" + name
        with opener.open(Request(urljoin(base,path),headers={"User-Agent":"ARCES-publication-check"}),timeout=30) as response:
            if response.status!=200 or "text/html" not in response.headers.get("Content-Type",""):
                raise ValueError("Expected HTML page at "+path)
            page=Page(); page.feed(response.read(10_000_000).decode("utf-8"))
            if page.policy!=CSP:
                raise ValueError("Missing enforced meta CSP at "+path)
            if "max-age=" not in response.headers.get("Strict-Transport-Security",""):
                raise ValueError("GitHub Pages HTTPS transport protection missing")
            for name in SECURITY_HEADERS:
                if not response.headers.get(name):
                    missing.add(name)
            document_url=response.geturl()
        for relative, integrity in page.scripts:
            asset=urljoin(document_url,relative)
            target=urlsplit(asset)
            if target.scheme!="https" or target.netloc!=parsed.netloc or not target.path.startswith(parsed.path):
                raise ValueError("Script escaped the project origin/path")
            with opener.open(asset,timeout=30) as response:
                if response.status!=200 or response.headers.get_content_type() not in ("text/javascript","application/javascript"):
                    raise ValueError("Unexpected JavaScript MIME type")
                raw=response.read(16_000_000)
                digest="sha384-"+base64.b64encode(hashlib.sha384(raw).digest()).decode()
                if digest!=integrity:
                    raise ValueError("Live script integrity mismatch: "+relative)
        verified.append(path)
    for path in (".env",".git/config","admin","src/main.cpp","data/raw/"):
        try:
            response=build_opener(NoRedirect()).open(urljoin(base,path),timeout=30)
        except HTTPError as error:
            if error.code not in (403,404):
                raise ValueError("Unexpected protected-path status") from error
        else:
            response.close()
            raise ValueError("Sensitive/unknown path returned success: "+path)
    with opener.open(urljoin(base,"404.html"),timeout=30) as response:
        expected=parsed.path+"explorer/index.html"
        if expected not in response.read(100_000).decode("utf-8"):
            raise ValueError("Project-aware 404 link is missing")
    report={"base_url":base,"verified_pages":verified,"script_integrity":"verified from live bytes","sensitive_paths":"403/404","custom_response_headers_not_provided":sorted(missing),"hosting_limit":"GitHub Pages does not apply the Cloudflare _headers file. Meta CSP does not prevent this site being framed."}
    if output:
        Path(output).write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,indent=2))
    return report


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--report",type=Path)
    parser.add_argument("--research", action="store_true", help="Verify all four research pages")
    args=parser.parse_args()
    check(args.url,args.report,args.research)
