# snip

| Home page | Click stats |
| --- | --- |
| ![snip home page with a guest short link and QR code](docs/images/home.png) | ![snip stats page showing three clicks and a 30-day UTC bar chart](docs/images/stats.png) |

snip is a small URL shortener. Guests can create links that expire after 24 hours. Account holders can keep links, delete them, view click statistics, and download QR codes.

## Features

- Seven-character alphanumeric short links and HTTP redirects.
- Guest links with a 24-hour expiry; registered links do not expire automatically.
- Account registration, login, and saved-link management.
- Total clicks and a zero-filled 30-day UTC chart for each owned link.
- Browser-generated QR codes with PNG download for new and saved links.
- Request limits on link creation, registration, and login.

See [the feature inventory](docs/FEATURES.md), [architecture](docs/ARCHITECTURE.md), and [API reference](docs/API.md).

## Stack

React, TypeScript, Vite, TanStack Query, React Router, Tailwind CSS, Recharts, and `qrcode.react` power the web app. NestJS, Prisma, and PostgreSQL power the API. Docker Compose runs PostgreSQL, the API, and Nginx, which serves the built web app and proxies API and redirect routes. Vitest, Supertest, and Testing Library cover the application.

## Set up from a fresh clone

Prerequisites: Git and Docker with the Compose plugin. Docker must be able to pull images, and port 8080 must be available.

```sh
git clone git@github.com:iliasgotweirdcodes/snip.git
cd snip
cp .env.example .env
```

Edit `.env` before starting. Choose a strong `POSTGRES_PASSWORD`, put that exact password in `DATABASE_URL`, and replace `JWT_SECRET` with a long random value. For example, generate a secret with `openssl rand -hex 32`. If the password contains URL-reserved characters, percent-encode them in `DATABASE_URL`.

```sh
docker compose up -d --build
docker compose ps
```

Open **http://localhost:8080**. The API container applies the checked-in Prisma migration before starting. For a quick check, `curl -I http://localhost:8080` should return `200 OK`. `docker compose logs api` shows startup errors. To stop the containers, run `docker compose down`; the PostgreSQL named volume is retained.

### Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | PostgreSQL | Password for the `snip` database user. |
| `DATABASE_URL` | API and Prisma | PostgreSQL connection string. In Compose, use host `postgres`, port `5432`, database `snip`, and the password above. |
| `JWT_SECRET` | API | Signs seven-day session tokens. Use a long random value. |

`TRUST_PROXY=1` and `NODE_ENV=production` are set for the API by `compose.yaml`. The web app is published at host port 8080; PostgreSQL and the API have no published host ports. The `.env` file is ignored by Git.

## Build, lint, and test

For local checks, install Node.js 22 and npm, then install the three lockfiles:

```sh
npm ci
npm --prefix api ci
npm --prefix web ci
DATABASE_URL=postgresql://localhost:5432/snip npm --prefix api run prisma:generate
npm run build
npm run lint
npm test
```

The generate command needs a URL for Prisma configuration but does not connect to a database. The API tests use a mocked Prisma service and bind local test sockets; PostgreSQL is not required for those tests. The web tests run in jsdom. The Compose smoke test above exercises a real PostgreSQL database and migration.

## Known limitations

- Rate limits use in-memory storage per API process. They are not shared across replicas or restarts. Creation allows 10 requests per minute per client address; registration and login each allow 5 per minute. Redirects are not rate limited.
- Nginx overwrites incoming `X-Forwarded-For` with the connecting address, and the API trusts one proxy hop. If another proxy is added in front, configure trusted real IP handling before using per-client limits.
- Production session cookies use `Secure`. Public deployments need HTTPS at Nginx or an upstream proxy; this Compose setup serves plain HTTP for localhost.
- Guests cannot revisit a dashboard for their links or stats. Guest links expire after 24 hours; no cleanup job removes expired records.
- An API dependency audit on 2026-12-21 reported **4 high and 2 low findings**. The high findings flow through Prisma's `@prisma/config`/`effect` and `mysql2` dependencies; the low finding concerns `minimatch` through the Nest CLI. This app uses PostgreSQL, not MySQL. `npm --prefix api audit --omit=dev` still reported the 4 high findings. Review current audit results before deployment; the current API image installs the Prisma CLI for migrations.
