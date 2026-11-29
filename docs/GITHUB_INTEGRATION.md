# GitHub API integration: release checker

ARCES integrates with the GitHub REST API to help users find the current stable
release, compare it with their installed version, and read release notes and
download links without leaving the terminal.

```powershell
.\build\windows-static\Release\arces.exe check-update
```

The network command currently supports Windows, using native WinHTTP and the
system certificate store. Other platforms receive a clear message and the releases
page link. Analysis commands continue to work without this network feature.

## API usage

- Method: `GET`.
- Endpoint: `https://api.github.com/repos/RipLiquid/ARCES/releases/latest`.
- Accept header: `application/vnd.github+json`.
- API version: `2026-03-10`.
- User-Agent: `ARCES/<installed-version>` with the repository URL.
- Authentication: none; no token or GitHub sign-in required for this public endpoint.

The checker runs only when explicitly invoked. It requests release metadata, not
climate files or analysis results. It does not upload local paths, coordinates,
temperature data, or reports. It does not read authentication tokens, poll in the
background, store credentials, download assets, or install software.

HTTPS certificates are verified by Windows. The transport uses five-second
timeouts for individual network phases, at most three redirects, a 1 MiB response
limit and a response-reading time budget. Redirects cannot downgrade HTTPS to HTTP.
There are no automatic retries: rate-limit responses stop the check, and a numeric
`Retry-After` value is shown when provided. These are per-phase timeouts, not a
guaranteed five-second total wall-clock deadline.

## Version and response handling

GitHub's latest-release endpoint selects a stable release. ARCES also rejects
drafts, prerelease flags and prerelease version tags in that response. Versions
follow Semantic Versioning precedence, including numeric minor/patch comparison,
prerelease identifiers and ignored build metadata. A release tag may begin with
`v`. Version strings longer than 256 characters are unsupported.

The command reports an available update, an equal installed version, or a local
version ahead of the latest stable release. For example, `0.5.0-dev` is newer than
`0.4.0`, but older than the eventual `0.5.0` stable release. It never recommends a
downgrade. Release/download links are constructed for the ARCES GitHub repository
from a validated tag, rather than accepting arbitrary links from response text.

Release notes are displayed as plain text, with terminal control bytes filtered
and long notes truncated. Markdown is not executed. The linked release page holds
the full notes and available downloads; a release may provide source archives
without a prebuilt Windows executable.

| Situation | Result | Exit code |
|---|---|---|
| Valid stable release | Version comparison, notes and release link | 0 |
| HTTP 404 | No published stable release returned; releases-page link | 0 |
| Offline, timeout or TLS failure | Clear connection error | 1 |
| HTTP 403/429 rate limit | Retry guidance; no automatic retry | 1 |
| Other HTTP error or invalid release JSON/tag | Error; no update recommendation | 1 |
| Extra command arguments | Usage error before network activity | 1 |

## Support and development

Public support: [ARCES Issues](https://github.com/RipLiquid/ARCES/issues) and
[RipLiquid's GitHub profile](https://github.com/RipLiquid). Please include your
ARCES version, Windows version and the error message; omit credentials and private
paths. The maintainer can provide a separate private email in program-registration
forms without publishing it in this repository.

Automated tests use injected responses, so CI does not require internet access,
GitHub tokens, or an existing published release. They cover version precedence,
update/no-update decisions, malformed and oversized payloads, missing releases,
rate limits, HTTP failures, safe output and single-request behavior. Live HTTPS
connectivity is verified separately during development; server availability and
public API quotas can affect live checks.

References: [GitHub releases API](https://docs.github.com/en/rest/releases/releases#get-the-latest-release),
[GitHub REST best practices](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api),
[Semantic Versioning](https://semver.org/).
