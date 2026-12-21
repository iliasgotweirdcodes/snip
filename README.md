# snip

## Local production stack

Copy `.env.example` to `.env`, set a strong `POSTGRES_PASSWORD`, put the same password in `DATABASE_URL`, and generate a random `JWT_SECRET`. The `.env` file is ignored by Git.

Run `docker compose up -d --build`. The web app is at `http://localhost:8080`. The API is reachable only through Nginx at `/api` and `/r`; Postgres and the API have no published ports. The API container applies Prisma migrations before starting.

Nginx replaces the incoming `X-Forwarded-For` header with the connecting address, and the API trusts exactly one proxy hop. This keeps rate limits tied to the visitor rather than a client-supplied header. If another proxy sits in front of Nginx, configure its trusted real IP handling before relying on per-visitor limits.

For a public deployment, terminate HTTPS at Nginx or an upstream proxy. Production session cookies use `Secure` and therefore require HTTPS outside localhost.

Run `npm run build`, `npm run lint`, and `npm test` from the repository root for the local gates.
