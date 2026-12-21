# API

Base URL in the Compose setup: `http://localhost:8080`. Nginx proxies `/api/*` and `/r/*` to NestJS. JSON requests use `Content-Type: application/json`. Auth uses the `snip_session` HTTP-only cookie; browser requests include it automatically on the same origin.

## Authentication

| Method and path | Request | Success | Common errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `{"email":"name@example.com","password":"at-least-8"}` | `201`, `{"id":"...","email":"name@example.com"}`, session cookie | `400` invalid input, `409` duplicate email, `429` rate limit |
| `POST /api/auth/login` | `{"email":"name@example.com","password":"..."}` | `200`, user object and session cookie | `400` invalid input, `401` invalid credentials, `429` rate limit |
| `POST /api/auth/logout` | No body | `204`, cookie cleared | — |
| `GET /api/auth/me` | Session cookie | `200`, user object | `401` unauthenticated |

Registration normalizes email to lowercase and requires an 8–128 character password. Login accepts a string password and uses the same `401` response for an unknown email and a wrong password. The session lasts seven days.

## Links

| Method and path | Request | Success | Common errors |
| --- | --- | --- | --- |
| `POST /api/links` | `{"url":"https://example.com/page"}`; session optional | `201`, `{"code":"Ab12Cd3","url":"https://example.com/page","expiresAt":null}` for an account link, or an expiry timestamp for a guest | `400` invalid URL, `429` rate limit |
| `GET /api/links` | Session cookie | `200`, array of `{id, code, url, createdAt, expiresAt}` objects, newest first | `401` unauthenticated |
| `DELETE /api/links/:id` | Session cookie | `204` | `401` unauthenticated, `404` unknown or another user's link |
| `GET /api/links/:id/stats` | Session cookie | `200`, stats object below | `401` unauthenticated, `404` unknown or another user's link |
| `GET /r/:code` | No auth | `302` with `Location` header; records one click | `404` unknown code, `410` expired link |

Only HTTP and HTTPS URLs up to 2048 characters are accepted. Guest links expire after 24 hours; account links have `expiresAt: null`. The short URL is the site origin plus `/r/` and the code, for example `http://localhost:8080/r/Ab12Cd3`.

Stats response example:

```json
{
  "totalClicks": 3,
  "days": [
    { "date": "2026-11-22", "clicks": 0 },
    { "date": "2026-11-23", "clicks": 0 }
  ]
}
```

`days` always has 30 consecutive UTC dates from 29 days ago through today; the example is abbreviated. `totalClicks` counts all recorded clicks, including clicks before that window. Days without clicks are returned with `0`.

## Errors and request limits

Errors use NestJS JSON responses with a `statusCode` and `message` (and often `error`). Validation messages may be arrays. Authenticated link operations use `404` for a link that belongs to someone else, without revealing its existence.

Link creation is limited to 10 requests per 60 seconds per client address. Registration and login are each limited to 5 requests per 60 seconds per client address. Limits are in memory for each API instance and do not apply to redirects. In the Compose setup, Nginx sends its observed client address to the API.
