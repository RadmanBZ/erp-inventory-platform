# ADR 0003: Cookie sessions with rotating refresh tokens and CSRF defence

**Status:** accepted

## Context
The client is a browser app. Tokens in `localStorage` are readable by any injected script.

## Decision
- The web app proxies `/api/*` to the API, so the browser sees one origin and cookies are first-party.
- Access token: 15-minute HS256 JWT in an `httpOnly`, `SameSite=Strict` cookie scoped to `/api`.
- Refresh token: opaque random value, only its SHA-256 is stored. It rotates on every use; reusing an
  already-rotated token revokes the whole session family (token theft detection).
- CSRF: `SameSite=Strict`, an `Origin` check on every state-changing request, and a double-submit
  token (`ledgr_csrf` cookie echoed in `x-csrf-token`).
- Passwords: argon2id (OWASP parameters), a dummy hash on unknown emails so timing does not reveal
  which accounts exist, lockout after 5 failures in 15 minutes, rate limits on login.
- The guard re-reads the user, role and permissions on each request (with a 10 s cache), so disabling a
  user or changing a role takes effect immediately rather than when the JWT expires.

## Consequences
- XSS cannot read tokens; CSRF needs to beat three independent checks.
- Sessions are listed and can be revoked per device from the account page.
