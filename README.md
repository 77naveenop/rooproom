# ROOPROOM — Omnichannel Women's Accessories Platform

> **Make Room for Style.** / *Style that feels like you.*

ROOPROOM is a full-stack TypeScript ecommerce, customisation, creator-affiliate, and omnichannel commerce platform tailored for an Indian-inspired contemporary women's hair accessories boutique.

## Project Structure

```
/rooproom
  /frontend        # React + TypeScript + Vite + Tailwind CSS + TanStack Query + RHF + Zod
  /backend         # Node.js + Express + TypeScript + Prisma Client + Zod + JWT + RBAC
  /database        # PostgreSQL Prisma schema (40+ tables), SQL migrations, seed script, PGlite dev runner
  /docs            # Architecture, DB design, REST API spec, omnichannel guide, PROGRESS.md
  /infrastructure  # Dockerfiles, docker-compose.yml (PostgreSQL 16 + Redis 7), nginx.conf
  /scripts         # Local zero-Docker runner (dev-all.mjs)
```

## Quick Start (Zero-Docker Local Development)

> For environments without Docker/PostgreSQL installed locally, ROOPROOM includes an embedded PostgreSQL wire-protocol runner (`@electric-sql/pglite`) so Prisma runs real PostgreSQL SQL locally.

1. **Install dependencies**:
   ```bash
   cd database && npm install
   cd ../backend && npm install
   cd ../frontend && npm install
   ```

2. **Generate Prisma Client, push schema & seed 15 sample products**:
   ```bash
   cd database
   npx prisma generate --schema=prisma/schema.prisma
   npx tsx src/bootstrap.ts
   ```

3. **Start the complete local stack** (PGlite `:5432` + Backend `:4000` + Frontend `:5173`):
   ```bash
   node scripts/dev-all.mjs
   ```
   Open `http://localhost:5173` in your browser.

## Docker Production / PostgreSQL Deployment

```bash
cp .env.example .env
# Edit JWT_SECRET, JWT_REFRESH_SECRET, RAZORPAY_*, and marketplace keys
docker compose -f infrastructure/docker-compose.yml up -d --build
docker compose -f infrastructure/docker-compose.yml exec backend npx prisma migrate deploy --schema=/app/database/prisma/schema.prisma
```

## Demo Accounts (Seeded Sample Data)

| Role | Email | Password |
|---|---|---|
| Founder / Owner Admin | `owner@rooproom.com` | `RooproomAdmin@2026` |
| Customer | `meera@example.com` | `RooproomUser@2026` |
| Approved Creator (`KAVYA10`) | `kavya.creator@example.com` | `RooproomUser@2026` |

> **Important**: All initial products, stock counts, and demo coupons (`WELCOME10`, `KAVYA10`) are clearly marked as sample data and can be updated or archived directly from the Admin Panel (`/admin`).

## Payment & Marketplace Safety Rules
- Payments use **server-side HMAC-SHA256 webhook verification** (`POST /api/v1/payments/webhook`).
- `PAYMENT_MODE=sandbox` enables the test webhook trigger (`/api/v1/payments/sandbox-confirm`) for development; set `PAYMENT_MODE=live` with official `RAZORPAY_*` keys in production.
- Marketplaces without active seller API credentials operate honestly via `Pending Setup` / `Manual Workflow` states with working CSV catalogue export and idempotent CSV order import.

## Running Automated Tests

```bash
cd backend
npm test
```
