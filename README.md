# Family Business Management System (FBMS)

Responsive browser-based management system for the family's **Karinderya** and **Sari-Sari Store**, built around the core principle:

> **Separate business records, one shared cash pool, and one consolidated financial overview.**

## Project Structure

```text
FBMS/
├── backend/                # NestJS REST API, TypeORM, PostgreSQL, Socket.IO, Swagger
├── frontend/               # React, TypeScript, Vite, Tailwind CSS
├── docs/                   # Build plan, architecture, ERD
└── docker-compose.dev.yml  # Optional local PostgreSQL container for development
```

## Prerequisites

- **Node.js** 20+ (tested on Node 24)
- **PostgreSQL** 16+ (native local installation or via `docker-compose.dev.yml`)

> **Windows PowerShell note:** If PowerShell script execution policy blocks `npm`, use `npm.cmd` (or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`).

## Local Development Setup

### 1. Start PostgreSQL
Ensure a local PostgreSQL database `fbms_dev` is running using **any** of these options:
- **Built-in local PostgreSQL launcher (no Docker or admin install required):**
  ```bash
  npm --prefix backend run db:local:start
  ```
- **Docker Compose:** `docker compose -f docker-compose.dev.yml up -d`
- **Native PostgreSQL:** Point `backend/.env` to your local PostgreSQL instance.

### 2. Configure Environment Files
Copy the local example templates (never commit real `.env` files):

```bash
# Backend
cp backend/.env.local.example backend/.env

# Frontend
cp frontend/.env.local.example frontend/.env.local
```

### 3. Install Dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 4. Run Database Migrations & System Seed

```bash
npm --prefix backend run migration:run
npm --prefix backend run seed:system
```

### 5. Create Initial Administrator Account (CLI — no hardcoded default credentials)

```bash
npm --prefix backend run seed:admin -- --username admin --name "System Administrator" --password "<strong-password>"
```

### 6. Start Development Servers

```bash
# Terminal 1 — Backend API + WebSockets (http://localhost:3000, Swagger at /api/docs)
npm --prefix backend run start:dev

# Terminal 2 — Frontend (http://localhost:5173)
npm --prefix frontend run dev
```

## Quality Checks

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Documentation

- [Build Plan](docs/PLAN.md)
- [Architecture & Cloud Deployment Topology](docs/architecture.md)
- [PostgreSQL ERD & Accounting Invariants](docs/erd.md)

npm.cmd --prefix backend run seed:admin -- --username admin --name "System Administrator" --password "@yqV3f4m"