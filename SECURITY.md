# Security

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's
**Security → Report a vulnerability** on this repository rather than opening a public issue.

## Controls in place

| Area | Control |
| --- | --- |
| Input | Every request body/query is validated with strict Zod schemas (unknown fields rejected, length limits, enum allowlists, control characters stripped). JSON bodies capped at 10 KB. |
| Injection | All SQL uses prepared statements with bound parameters. |
| XSS / clickjacking | Helmet sets a strict Content-Security-Policy (only `self` + the specific CDNs the site uses, `frame-ancestors 'none'`, `object-src 'none'`), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`. |
| Transport | HSTS (2 years) in production. Put the app behind HTTPS (reverse proxy or platform TLS). |
| CSRF | Write endpoints only accept `application/json`, which cross-site forms can't send without a CORS preflight; CORS is an explicit origin allowlist. |
| Abuse / spam | Per-IP rate limits (forms: 10/hour, API: 300/15 min, admin: 100/15 min) and a honeypot field on forms. |
| AuthN | Admin API requires a 32+ char bearer token, compared in constant time. The server refuses to start in production without one. |
| Data exposure | Only allowlisted static file types are served; `server/`, `data/`, `node_modules/`, dotfiles, `package.json`, `.env` etc. return 404. Errors never leak stack traces. Admin responses are `no-store`. Newsletter responses don't reveal whether an email was already subscribed. |
| Logging | Structured JSON logs (pino); `Authorization`/`Cookie` headers redacted; request bodies (personal data) are never logged. |
| Supply chain | `npm audit` + gitleaks + CodeQL + Trivy in CI; Dependabot for npm, Docker and Actions. |
| Runtime | Non-root container, read-only root filesystem, all capabilities dropped, `no-new-privileges`, resource limits. |

## Operational checklist

- Generate `ADMIN_TOKEN` with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and store it in your host's secret manager, not in git.
- Set `TRUST_PROXY` to the number of proxies in front of the app so rate limiting sees real client IPs.
- Back up the `/data` volume regularly. It holds customer personal data (names, emails, phone numbers), so treat backups as sensitive.
- Rotate `ADMIN_TOKEN` if it may have leaked.
