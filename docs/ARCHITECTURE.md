# Architecture

## Runtime

```mermaid
flowchart LR
    Browser[Browser: React app] -->|HTTP :8080| Nginx[Nginx: static files and reverse proxy]
    Nginx -->|/api and /r| API[NestJS API]
    API -->|Prisma with pg adapter| DB[(PostgreSQL)]
    API -->|signed session cookie| Browser
    Browser -->|QR canvas and PNG download| Local[Browser only]
```

`compose.yaml` starts the three services. Nginx serves Vite's built files, routes `/api/` and `/r/` to the API, and falls back to `index.html` for client routes. The API is a NestJS app with auth and links modules. Prisma connects through `@prisma/adapter-pg`. The API container runs `prisma migrate deploy` before it starts. Only Nginx publishes a host port.

Requests to register or log in receive a JWT in the `snip_session` HTTP-only cookie. The API reads this cookie for protected routes. Link creation also accepts guests; it attaches a user ID when a valid session exists. A successful redirect records one click before returning a 302. Stats first verify ownership, then use one SQL request: a grouped 30-day range and an all-time total. The service fills missing UTC days with zero.

Nginx replaces any incoming `X-Forwarded-For` header with the connecting address. The API trusts one proxy hop for client-address rate limits. Session cookies have `SameSite=Lax` and are `Secure` when `NODE_ENV=production`.

## Database schema

```mermaid
erDiagram
    User o|--o{ Link : owns
    Link ||--o{ Click : receives
    User {
        string id PK
        string email UK
        string passwordHash
        datetime createdAt
    }
    Link {
        string id PK
        string code UK
        string originalUrl
        datetime createdAt
        datetime expiresAt
        string userId FK
    }
    Click {
        string id PK
        string linkId FK
        datetime clickedAt
    }
```

`Link.userId` is nullable for guests. `Link.expiresAt` is null for account-owned links. Deleting a user cascades to owned links; deleting a link cascades to its clicks. `Link.code` is unique and limited to seven characters; `Link.originalUrl` is limited to 2048 characters. Indexes cover `(Link.userId, Link.createdAt)` and `(Click.linkId, Click.clickedAt)`. Clicks have no IP or user-agent columns. The source of truth is `api/prisma/schema.prisma` and its checked-in migration.
