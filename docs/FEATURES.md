# Features

This inventory describes the current implementation. Paths are relative to the repository root.

| Feature | Behavior | Implementation files |
| --- | --- | --- |
| Short-link creation | Accepts HTTP or HTTPS URLs up to 2048 characters, generates a seven-character alphanumeric code, and retries unique-code collisions up to five times. | `api/src/links/create-link.dto.ts`, `api/src/links/code.ts`, `api/src/links/links.controller.ts`, `api/src/links/links.service.ts`, `api/prisma/schema.prisma`, `web/src/App.tsx`, `web/src/api.ts` |
| Guest expiry | Guest links expire 24 hours after creation. The response shows the expiry and the home page explains it. | `api/src/links/links.service.ts`, `api/src/links/links.controller.ts`, `web/src/App.tsx` |
| Redirects and click recording | `/r/:code` sends a 302 for a live link, 404 for an unknown code, and 410 for an expired link. Each successful redirect writes a `Click` with a link ID and timestamp; no IP address or user agent is stored. | `api/src/links/links.controller.ts`, `api/src/links/links.service.ts`, `api/prisma/schema.prisma`, `api/prisma/migrations/20261221182948_init/migration.sql`, `web/nginx.conf` |
| Accounts and sessions | Registration and login use Argon2 password hashes and a signed, seven-day HTTP-only cookie. Logout clears it. | `api/src/auth/auth.dto.ts`, `api/src/auth/auth.controller.ts`, `api/src/auth/auth.service.ts`, `web/src/App.tsx`, `web/src/api.ts` |
| Saved links and ownership | Signed-in users can list and delete their links. Listing filters by owner; deleting another user's link returns 404. | `api/src/links/links.controller.ts`, `api/src/links/links.service.ts`, `api/prisma/schema.prisma`, `web/src/App.tsx`, `web/src/api.ts` |
| Click statistics | Owners can view all-time clicks and clicks for each of the last 30 UTC days, including zero days. Other users receive 404. The daily grouped query uses the `(linkId, clickedAt)` index. | `api/src/links/links.controller.ts`, `api/src/links/links.service.ts`, `api/prisma/schema.prisma`, `web/src/App.tsx`, `web/src/api.ts` |
| Stats chart | The stats page shows loading, empty, and error states plus an accessible Recharts bar chart. My links has a stats link for each saved link. | `web/src/App.tsx`, `web/src/api.ts` |
| QR codes and PNG download | The browser renders a QR code for the short URL and downloads it as PNG. It appears after guest creation and beside saved links. No external QR service is called. | `web/src/App.tsx`, `web/src/api.ts`, `web/package.json` |
| Copy short link | The home and saved-links views copy the short URL to the clipboard and show feedback. | `web/src/App.tsx`, `web/src/api.ts` |
| Rate limits | Link creation allows 10 requests per minute per client address. Registration and login each allow 5 per minute. Redirects are not throttled. | `api/src/app.module.ts`, `api/src/links/links.controller.ts`, `api/src/auth/auth.controller.ts`, `web/nginx.conf`, `api/src/main.ts` |
| Local deployment | Compose starts PostgreSQL, the API, and the Nginx-served web app. The API applies Prisma migrations at startup. | `compose.yaml`, `api/Dockerfile`, `web/Dockerfile`, `web/nginx.conf`, `.env.example` |
