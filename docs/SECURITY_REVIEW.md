# Climate Explorer publication security review

## Research feature review · 2026-12-06

- Compare links accept known grid IDs, bounded years, a metric allowlist, and
  the annual data checksum. Results are rendered as text or numeric SVG values.
- The seasonal and heat file pickers parse local JSON under 16 MiB. The schema
  checks restrict coordinates, date ranges, identifiers, value ranges, and
  record counts. The files do not leave the browser.
- The publication audit checks all first-party explorer JavaScript for
  executable DOM and network sinks. Packaged data scripts must contain only a
  JSON assignment to their declared namespace. These checks run alongside CSP,
  subresource integrity, and the explicit publication allowlist.
- OSV and upstream GitHub Advisories reported no published matching advisories
  for the bundled Leaflet 1.9.4. The reviewed publication bundle and repository
  passed fully redacted Gitleaks scans.
- The current live GitHub Pages release passed HTTPS/HSTS, meta CSP, live
  script integrity, and sensitive-path checks. GitHub Pages does not apply
  the custom `_headers` file, including HTTP `frame-ancestors` protection.
  After rollout, use `tools/check_live_pages.py --research` on the deployed URL.

References: [OWASP ASVS 5.0](https://asvs.owasp.org/) and
[OWASP CSP guidance](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet).

## Original publication review

Reviewed **2026-11-29** for the static ARCES Climate Explorer and Ontario case
study. The audit used current OWASP guidance, source review, Gitleaks, the OSV
advisory API, artifact checks, local HTTP probes and browser tests. It is not an
exhaustive penetration test, and does not certify the absence of all vulnerabilities.
No public hosting endpoint was supplied or deployed as part of this review.

## Architecture and trust boundary

The browser displays public, committed climate exports. There is no application
server, authentication/session system, administration API, database, file-upload
endpoint, payment processing, coupon redemption, or AI/LLM service. The Windows
CLI's `check-update` GitHub request is separate from the website; no GitHub token
or GitHub API connection is used by the browser.

Only a generated `dist/` directory is intended for publication. Do not publish the
checkout, `build/`, raw downloads, source credentials, or the Python preview server.
Changing a public cell ID changes the displayed public record; it does not grant
access to private records. The application never treats URL parameters as code,
file paths or fetch destinations.

## Screenshot risks: applicability and disposition

| Screenshot example | Security category | ARCES disposition |
| --- | --- | --- |
| Type `/admin` | Forced browsing / broken access control | No admin feature. Bundle excludes internal files; local preview returns 404. Verify production unknown-path handling too. |
| Change an ID in a URL | IDOR / object-level authorization | Cell IDs refer only to already-public bundled data. Known IDs are selected from the dataset; unknown IDs fall back without HTML rendering or network access. |
| API key in the browser | Secret exposure | No website credentials/API keys. No remote runtime services. Redacted history, authored-file and publication scans added. |
| Edit a price | Client-trusted business logic | No commerce or price endpoint. If added later, enforce prices on a trusted server. |
| Order negative quantities | Validation / business-logic abuse | No orders or inventory. Do not implement future enforcement only in browser controls. |
| Fake a payment | Payment verification failure | No payments/webhooks. Future server-side provider verification requires a fresh review. |
| Redeem repeatedly | Replay / race conditions | No redemption or state-changing endpoints. Future transactions need atomic, idempotent server-side handling. |
| Admin at signup | Mass assignment / privilege escalation | No signup, roles or session creation. |
| Guess a login code | Authentication / brute force | No login codes or recovery flow. |
| Prompt-inject an AI | LLM trust-boundary failure | No AI/LLM feature or tool execution in this site. |
| Script in a username | Stored/reflected/DOM XSS | No usernames. Relevant search, URL and metadata inputs use text nodes or controlled numeric attributes. Publish CSP blocks inline/evaluated JS. |
| Upload a non-photo | Unsafe uploads / active content | No uploads. Published SVGs are inspected for scripts, handlers, foreign objects and external references. |
| `.env` in Git | Leaked credentials | Gitleaks found no leaks in reachable history or authored files at review time. Credential files are ignored and excluded from publication. Detection is not proof no secret can exist. |
| Query a database | SQL/NoSQL injection / exposed database | No database, query endpoint or connection string. Static search never builds a database query. |

Absent features are recorded as **not applicable**, not as vulnerabilities that
were discovered and fixed. Adding those features changes the threat model.

## Changes made before publication

- Added an explicit 32-source-file publication allowlist plus 4 generated files.
  The builder refuses an existing nonempty output directory. Artifact audits
  reject extra files, symlinks, broken links and changed hashes. `.git`, `.env`,
  `.vscode`, raw data, native binaries and build tools cannot enter this bundle
  through recursive repository copying.
- Added early HTML meta CSP plus a static-host `_headers` file: same-origin scripts,
  no inline JavaScript, no `eval`, no connections, workers, embeds, base override or
  form submissions. All published external script tags carry SHA-384 integrity.
- Added `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, no-referrer,
  restricted browser permissions, same-origin opener/resource policies, and HSTS.
  HSTS takes effect only on HTTPS. The host's wildcard CORS header is removed in
  the Cloudflare Pages configuration.
- Kept a **style-only** `'unsafe-inline'` CSP exception for Leaflet's positioning
  and the saved report's inline CSS. JavaScript has no such exception. A fully
  strict style policy would need changes to the legacy report and map library.
- Changed application place/region labels to DOM text elements. Numeric CSV
  exports use validated numeric cell IDs and values, not arbitrary user strings.
- Hardened the build-time JSON path against prototype-related keys, nonfinite
  values and excessive nesting; encoded markup delimiters when serializing data.
- Added publication tests, a pinned/checksummed Gitleaks installer, redacted scans
  of reachable Git history and authored working files, an OSV check, and an
  immutable checkout-action pin. CI prepares/audits the site but does not deploy it.

## Evidence

- **Gitleaks 8.30.1**, official release archive SHA-256
  `d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e`:
  no leaks detected in the initial 20 non-merge commit diffs reachable via `--all`,
  or in the authored working-file scan. The original repository has 38 reachable
  commits including merges. Re-run the scan on the final review commit.
- **OSV query**, npm `leaflet` **1.9.4**, 2026-11-29: no matching published advisory
  returned. The upstream Leaflet advisory page also listed none. This is a
  point-in-time database result, not a guarantee about unknown vulnerabilities.
  Vendored file hashes are independently checked by the packaging tests.
- Publication tests reject unexpected `.env` files, modified JS, inline scripts,
  event handlers, unsafe URLs/embeds, prototype keys and nonfinite metadata. Local
  HTTP checks verify configured headers, 404s for sensitive/internal/unknown paths,
  and 405s for POST/PUT/PATCH/DELETE.
- Browser checks on the built publication artifact: map and case-study scripts
  load with integrity/CSP enforced; playback and cell charts work. Script-like
  search and query parameters do not create executable DOM. A local test canary
  runs a permitted same-origin external script but does not run its inline script.
- Existing Ontario export fidelity and scientific validation are retained. This
  review does not re-audit native NetCDF parsing, C++ dependency vulnerabilities,
  OS/browser security, or certify hosting-provider controls.

## Publication procedure and remaining host verification

```powershell
python -m unittest discover -s tests -p "test_site_security.py"
python tools/build_site.py
python tools/check_site_security.py dist
python tools/check_web_dependencies.py
# Use the verified Gitleaks executable, then scan the generated bundle too:
python tools/check_secrets.py --gitleaks "C:\path\to\gitleaks.exe"
& "C:\path\to\gitleaks.exe" dir --redact=100 --no-banner dist
```

Use a fresh output directory for each build. The default `dist/` is ignored by
Git. For local review with the configured headers, run:

```powershell
python tools/preview_site.py dist --port 8000
```

Deploy **only `dist/`** to an HTTPS static host which actually honors the supplied
headers (for example Cloudflare Pages static assets). Do not add Pages Functions,
Workers, SPA catch-all rewrites, or a backend without another review. The supplied
top-level `404.html` prevents a missing route being treated as an SPA entry point
on Cloudflare Pages. No deployment or hosting credential is included in CI.

`_headers` is provider-specific: uploading it does not automatically configure
other hosts. GitHub Pages does not apply this Cloudflare configuration. A meta
CSP alone cannot enforce `frame-ancestors`, HSTS or response MIME controls. The
publish check must run against the actual host before treating its protections
as verified:

```powershell
python tools/check_live_site.py https://YOUR-OWN-SITE.example
```

That checker verifies HTTPS response policies and selected sensitive paths; it
does not deploy or perform destructive tests. Also verify the provider enforces
HTTPS redirects, correct MIME types, static-only routing and its access controls.
Keep source control and hosting accounts protected with MFA and minimum privileges.
No statement that the live website is secure is made until an actual deployment
has been checked. Repeat dependency/advisory checks before releases.

## Research sources

- [OWASP Top 10:2025](https://top10.owasp.org/): access control, misconfiguration,
  supply chain, injection, insecure design and authentication risks.
- [OWASP IDOR prevention](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html).
- [OWASP business-logic security](https://cheatsheetseries.owasp.org/cheatsheets/Business_Logic_Security_Cheat_Sheet.html).
- [OWASP DOM XSS prevention](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html).
- [OWASP secrets management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).
- [MDN CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP).
- [Cloudflare Pages response headers](https://developers.cloudflare.com/pages/configuration/headers/)
  and [serving/404 behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/).
- [GitHub Pages HTTPS/security limits](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https).
- [OSV query API](https://google.github.io/osv.dev/post-v1-query/).
- [Leaflet advisories](https://github.com/Leaflet/Leaflet/security/advisories).
- [Gitleaks 8.30.1](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1).
requirements; `tools/check_live_pages.py` verifies Pages-specific protections and
reports unavailable response controls, without treating them as present.
