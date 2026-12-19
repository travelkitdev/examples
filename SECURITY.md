# Security Policy

This repository follows the organization-wide [TravelKit Security Policy](https://github.com/travelkitdev/.github/blob/main/SECURITY.md).

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for suspected security vulnerabilities. Report them privately to **security@travelkit.dev** (or via GitHub Security Advisories on this repository).

- Integration starters under `integrations/` refuse to send requests to non-mock hosts unless `TRAVELKIT_ALLOW_LIVE=true` and explicit credentials are provided.
- Never commit live API keys, OAuth secrets, or PII into fixtures, agent templates, or dataset pull requests.
