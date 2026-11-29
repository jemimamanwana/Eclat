# Eclat-French-luxury
A french luxury brand company

The site (HTML/CSS/JS in the repo root) is served by a small Node.js API that stores
private-appointment requests and newsletter sign-ups.

## Run locally

Requires Node.js 22.13+.

```bash
cp .env.example .env      # then set ADMIN_TOKEN
npm install
npm run dev               # http://localhost:3000
```

| Command        | What it does                       |
| -------------- | ---------------------------------- |
| `npm start`    | Start the server                   |
| `npm run dev`  | Start with auto-reload             |
| `npm test`     | Run the API test suite             |
| `npm run lint` | Lint server and frontend JS        |

## Run with Docker

```bash
cp .env.example .env      # set ADMIN_TOKEN (32+ chars)
docker compose up -d --build
```

The SQLite database is kept in the `eclat-data` volume. Back it up with:

```bash
docker compose exec eclat sh -c "cp /data/eclat.db /data/backup.db"
docker compose cp eclat:/data/backup.db ./backup.db
```

## API

Public (rate-limited to 10 submissions per IP per hour):

| Method | Path                | Body                                                   |
| ------ | ------------------- | ------------------------------------------------------ |
| POST   | `/api/appointments` | `{ name, email, phone, location, message? }`           |
| POST   | `/api/newsletter`   | `{ email }`                                            |

`location` is one of `paris`, `london`, `new-york`, `dubai`, `tokyo`.

Admin (needs `Authorization: Bearer $ADMIN_TOKEN`):

| Method | Path                                   | Notes                                                  |
| ------ | -------------------------------------- | ------------------------------------------------------ |
| GET    | `/api/admin/appointments?limit&offset` | Newest first                                           |
| PATCH  | `/api/admin/appointments/:id`          | `{ status: new \| contacted \| confirmed \| cancelled }` |
| GET    | `/api/admin/subscribers?limit&offset`  |                                                        |
| DELETE | `/api/admin/subscribers?email=…`       | Unsubscribe / GDPR erasure                             |

Health: `GET /healthz` (process up), `GET /readyz` (database reachable).

```bash
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:3000/api/admin/appointments
```

### Hosting the site separately (e.g. GitHub Pages)

Deploy the API somewhere (Render, Fly.io, a VPS with Docker…), then:

1. Set `CORS_ORIGINS=https://<your-pages-domain>` on the server.
2. Add `<script>window.ECLAT_API_BASE = 'https://<your-api-domain>';</script>` before `Eclat.js` in the HTML pages.

## DevOps

- **CI** (`.github/workflows/ci.yml`): lint, tests, `npm audit`, gitleaks secret scan,
  Docker build + container smoke test, Trivy image vulnerability scan.
- **CodeQL** (`.github/workflows/codeql.yml`): static security analysis on every push/PR and weekly.
- **Dependabot**: weekly updates for npm packages, the Docker base image and GitHub Actions.
- **Container**: multi-stage build, runs as non-root, read-only filesystem, all Linux
  capabilities dropped, memory/CPU limits, health check, graceful shutdown via tini.

## Security

See [SECURITY.md](SECURITY.md).
