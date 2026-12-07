"""Regression checks for the static publication boundary and browser policies."""
import functools
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_site
import check_site_security as security
import build_explorer
import check_live_site
from preview_site import Handler, ThreadingHTTPServer


class PublicationSecurityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="arces-security-tests-")
        cls.output = Path(cls.temp.name) / "site"
        build_site.build(cls.output)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def test_only_allowlisted_files_are_published(self):
        self.assertEqual(security.check(self.output), len(build_site.PUBLISH_FILES) + len(build_site.GENERATED_FILES))
        for forbidden in (".git", ".vscode", ".env", "src", "tools", "data/raw", "results", "explorer/brand"):
            self.assertFalse((self.output / forbidden).exists())

    def test_data_assets_are_single_inert_json_assignments(self):
        with tempfile.TemporaryDirectory() as directory:
            asset = Path(directory) / "heat-data.js"
            for payload in ('window.ARCES_HEAT = {};\nwindow.extra = 1;\n',
                            'window.ARCES_HEAT = {"__proto__": {}};\n'):
                asset.write_text(payload, encoding="utf-8")
                with self.assertRaises(ValueError):
                    security.check_browser_script(asset)

    def test_first_party_script_audit_checks_new_filenames(self):
        with tempfile.TemporaryDirectory() as directory:
            asset = Path(directory) / "new-research.js"
            asset.write_text("const safe = 1;\n", encoding="utf-8")
            security.check_browser_script(asset)
            asset.write_text("document.write", encoding="utf-8")
            asset.write_text(asset.read_text(encoding="utf-8") + "();\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "dangerous DOM"):
                security.check_browser_script(asset)

    def test_project_base_path_in_404(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "site"
            build_site.build(output, base_path="/ARCES/")
            self.assertIn('href="/ARCES/explorer/index.html"', (output / "404.html").read_text(encoding="utf-8"))
            self.assertEqual(security.check(output), len(build_site.PUBLISH_FILES) + len(build_site.GENERATED_FILES))

    def test_unsafe_base_path_is_refused(self):
        for path in ("https://other.invalid/", "/../", "/ARCES", '/x" onload="x/'):
            with self.subTest(path=path), self.assertRaises(ValueError):
                build_site.build(Path(self.temp.name) / "invalid", base_path=path)

    def test_nonempty_output_is_refused(self):
        with tempfile.TemporaryDirectory() as directory:
            secret = Path(directory) / ".env"
            secret.write_text("PRIVATE_CONFIGURATION=not-for-publication", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "new or empty"):
                build_site.build(Path(directory))
            self.assertTrue(secret.is_file())

    def test_extra_files_are_rejected_by_publication_audit(self):
        extra = self.output / ".env"
        try:
            extra.write_text("PRIVATE_CONFIGURATION=not-for-publication", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "allowlist"):
                security.check(self.output)
        finally:
            extra.unlink(missing_ok=True)

    def test_tampered_script_fails_integrity(self):
        script = self.output / "explorer/core.js"
        original = script.read_bytes()
        try:
            script.write_bytes(original + b"\n/* unexpected modification */")
            with self.assertRaisesRegex(ValueError, "hash mismatch"):
                security.check(self.output)
        finally:
            script.write_bytes(original)

    def test_inline_scripts_handlers_and_embeds_are_rejected(self):
        for attack in ('<script>window.compromised=true</script>', '<img src="icon.svg" onerror="alert(1)">', '<iframe src="index.html"></iframe>', '<a href="javascript:alert(1)">x</a>'):
            with self.subTest(attack=attack), self.assertRaises(ValueError):
                page = security.Page()
                page.feed(build_site.protected_html('<head><meta charset="utf-8"></head>' + attack))

    def test_prototype_keys_and_nonfinite_metadata_are_rejected(self):
        for data in ({"__proto__": {"polluted": True}}, {"properties": {"constructor": {}}}, {"bounds": {"south": float("nan")}}):
            with self.subTest(data=data), self.assertRaises(ValueError):
                build_explorer.validate_json_tree(data)

    def test_script_like_metadata_is_serialized_as_data(self):
        payload = {'name': '</script><img src=x onerror="alert(1)">\u2028&'}
        encoded = build_explorer.serialize(payload)
        self.assertNotIn("<", encoded)
        self.assertNotIn(">", encoded)
        self.assertEqual(json.loads(encoded), payload)

    def test_live_checker_requires_uncredentialed_https_origin(self):
        for url in ("http://example.invalid", "https://user:password@example.invalid", "https://example.invalid/private", "https://example.invalid/?token=example"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                check_live_site.check(url)

    def test_live_checker_refuses_cross_origin_or_http_redirect(self):
        handler = check_live_site.SameOriginRedirect("https://example.invalid/")
        request = Request("https://example.invalid/explorer/index.html")
        for target in ("http://example.invalid/", "https://other.invalid/"):
            with self.subTest(target=target), self.assertRaises(ValueError):
                handler.redirect_request(request, None, 302, "Redirect", {}, target)

    def test_headers_sensitive_paths_and_write_methods(self):
        class QuietHandler(Handler):
            def log_message(self, *args):
                pass
        server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(QuietHandler, directory=str(self.output)))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{server.server_port}"
        try:
            with urlopen(base + "/explorer/index.html", timeout=5) as response:
                self.assertEqual(response.status, 200)
                for name, value in build_site.SECURITY_HEADERS.items():
                    self.assertEqual(response.headers[name], value)
            for path in ("/admin", "/.env", "/.git/config", "/%2eenv", "/src/main.cpp", "/data/raw/", "/explorer/vendor/"):
                with self.subTest(path=path), self.assertRaises(HTTPError) as error:
                    urlopen(base + path, timeout=5)
                self.assertEqual(error.exception.code, 404)
            for method in ("POST", "PUT", "PATCH", "DELETE"):
                with self.subTest(method=method), self.assertRaises(HTTPError) as error:
                    urlopen(Request(base + "/explorer/index.html", method=method, data=b""), timeout=5)
                self.assertEqual(error.exception.code, 405)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=5)


if __name__ == "__main__":
    unittest.main()
