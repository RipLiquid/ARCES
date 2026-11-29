# Security

The Climate Explorer is a static, public-data viewer. It has no authentication,
administration API, payment system, uploads, AI service, or database. See
[the publication review](docs/SECURITY_REVIEW.md) for the threat model, current
controls, test evidence and remaining hosting checks.

Publish only a verified output from `python tools/build_site.py`. Do not serve the
repository root or use the local preview server as an internet-facing service.
CI does not deploy the site. Response headers and HTTPS must be verified on the
actual hosting origin before publication is signed off.

For a suspected vulnerability, use GitHub's private vulnerability reporting if
enabled for this repository. Otherwise contact the maintainer via
[RipLiquid's GitHub profile](https://github.com/RipLiquid), asking for a private
reporting channel. Do not post credentials, personal data or a working exploit
against a live service in a public issue.

Security checks are point-in-time evidence, not a guarantee of zero vulnerabilities.
Changes adding a backend, secrets, accounts or external services need a new review.
