# FBMS Architecture & Deployment Topology

## 1. Repository Layout

The project cleanly separates `frontend/` and `backend/` into independent top-level directories so each can be developed, tested, and deployed independently (for example, setting a static host's root directory to `frontend/` and a Node service host's root directory to `backend/`).

- `frontend/` — React + TypeScript + Vite + Tailwind CSS (+ optional PWA manifest)
- `backend/` — NestJS modular monolith + TypeORM + PostgreSQL + Socket.IO + Swagger
- `docs/` — [PLAN.md](./PLAN.md), this architecture guide, and [erd.md](./erd.md)

## 2. Environment Separation

### Local Development
- **Frontend:** `http://localhost:5173` (configured via `frontend/.env.local`)
- **Backend API & Socket.IO:** `http://localhost:3000` (configured via `backend/.env`)
- **Database:** Local PostgreSQL (`fbms_dev`, clearly identified as development data)
- **Visual indicator:** Non-production builds display a `DEVELOPMENT` environment badge in the UI.
- **Demo data guard:** Optional dev-only demo seeds are blocked whenever `NODE_ENV=production`.

### Cloud Production (Provider-Neutral)
- **Frontend:** Managed static/CDN hosting over HTTPS (`https://<frontend-domain>`). Built with `VITE_API_BASE_URL` and `VITE_WS_URL` pointing to the production backend HTTPS URL (production builds reject `localhost` API URLs).
- **Backend:** Managed Node.js application service over HTTPS/WSS (`https://<api-domain>`). Connects to PostgreSQL over private networking or TLS-enforced credentials. Exposes `/api/v1/health/live` and `/api/v1/health/ready`.
- **Database:** Managed PostgreSQL. Never exposed to family devices or unauthenticated public traffic. Automated daily backups plus scheduled independent `pg_dump` exports to off-provider storage with a tested restore procedure.
- **Real-time updates:** Authenticated Socket.IO gateway over WSS. Events are emitted only after PostgreSQL transactions commit successfully. Clients show live connection state (`Connected` / `Reconnecting` / `Offline`) and refetch affected REST endpoints upon reconnection.
- **Multi-device access:** Family devices at the karinderya and at home connect over separate internet connections to the hosted HTTPS URL.

## 3. Cloud Provider Evaluation Matrix (Verify Current Terms Before Phase 7)

> **Policy:** Do not commit to any free-tier provider until its current limits, idle/sleep policies, database expiry/suspension rules, backup/export features, bandwidth caps, and commercial-use terms are verified. Never select a provider that automatically deletes or expires the sole production database without an approved backup and migration plan.

| Layer | Candidate Examples | Required Verification Criteria |
| --- | --- | --- |
| **Static Frontend Host** | Cloudflare Pages, Netlify, Vercel, Render Static | HTTPS + custom domain, SPA rewrite rules, build-time env vars, commercial-use terms, bandwidth caps |
| **Node.js Backend Host** | Railway, Render Web Service, Fly.io, DigitalOcean App Platform | Always-on vs. idle sleep (critical for Socket.IO + morning 5:00 AM rush), WebSocket support, HTTPS, env secrets, logs/monitoring, pricing |
| **Managed PostgreSQL** | Neon, Supabase Postgres, Railway Postgres, Render Postgres, DigitalOcean Managed DB | No silent DB expiry/deletion on idle, private/TLS connection, storage & connection limits, automated backups, standard `pg_dump` exportability, commercial-use terms |
| **Independent Backup Storage** | Cloudflare R2, Backblaze B2, AWS S3, encrypted external drive | Off-provider retention of scheduled `pg_dump` archives + periodic restore test into a staging/test DB |

## 4. Security Controls

- Passwords hashed with `bcryptjs` (cost factor 12) and never returned in API responses or logs.
- JWT access tokens validated on both REST guards and Socket.IO handshakes.
- RBAC permissions and business-unit access enforced on backend controllers, services, and WebSocket room subscriptions.
- Strict CORS origin allowlist in production (`CORS_ALLOWED_ORIGINS`); never wildcard `*` with credentials.
- Rate limiting (`@nestjs/throttler`) on authentication and sensitive endpoints.
- TypeORM `synchronize` is hardcoded to `false` in all environments; all schema changes run via versioned migrations.
- PWA service worker (when enabled) never caches authenticated `/api/*` or `/socket.io/*` responses.
