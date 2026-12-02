# Deploying ROOPROOM to `rooproom.com`

## Option A — Single VPS with Docker + Automatic HTTPS (Recommended for Full-Stack Control)
Ideal for DigitalOcean, Hetzner, AWS EC2, or Linode (2 vCPU / 2–4 GB RAM Ubuntu 24.04).

### 1. Point DNS for `rooproom.com`
At your domain registrar (or Cloudflare DNS):
- `A` record `@` -> `<YOUR_SERVER_PUBLIC_IP>`
- `A` record `www` -> `<YOUR_SERVER_PUBLIC_IP>` (or `CNAME www -> rooproom.com`)

*(If using Cloudflare proxy orange-cloud, set SSL/TLS mode to **Full (strict)**.)*

### 2. Configure Production Environment
On the server, clone/copy `/rooproom` and create `.env` in `/rooproom/infrastructure/.env`:
```env
POSTGRES_USER=rooproom
POSTGRES_PASSWORD=<generate-strong-password>
POSTGRES_DB=rooproom
JWT_SECRET=<64-char-random-hex>
JWT_REFRESH_SECRET=<different-64-char-random-hex>
PAYMENT_MODE=sandbox   # Switch to 'live' only after adding Razorpay live keys & testing webhook
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=<strong-webhook-secret>
```

### 3. Launch & Migrate
```bash
cd rooproom/infrastructure
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec backend npx prisma migrate deploy --schema=/app/database/prisma/schema.prisma
```
*(To load initial 15 sample products + RBAC roles + owner user, run the seed once, then immediately change the owner password in `/account` or database.)*

Caddy ([Caddyfile](./Caddyfile)) automatically obtains Let's Encrypt TLS certificates for `https://rooproom.com` and redirects `www.rooproom.com` -> `https://rooproom.com`.

---

## Option B — Managed Split Hosting (Cloudflare/Netlify/Vercel + Managed Node/PostgreSQL)
1. **Database**: Managed PostgreSQL (Neon, Supabase, RDS, or Railway).
2. **Backend**: Deploy `/backend` + `/database` to Railway, Render, or Fly.io with `FRONTEND_URL=https://rooproom.com,https://www.rooproom.com`.
3. **Frontend**: Deploy `/frontend` (`npm run build`, output `dist/`) to Cloudflare Pages or Netlify with `VITE_API_URL=https://api.rooproom.com/api/v1`, then attach `rooproom.com` custom domain.

---

## Pre-Launch Testing Checklist on `rooproom.com`
1. Verify `https://rooproom.com/api/v1/health` returns `{"status":"ok"}`.
2. Verify SSL certificate & `www.rooproom.com` -> `https://rooproom.com` redirect.
3. Log into `https://rooproom.com/admin`, change default demo password, and replace sample product data (`isSampleData: true`) with real photography and stock counts.
4. Keep `PAYMENT_MODE=sandbox` to test an end-to-end order first; then switch to Razorpay Test Mode -> Razorpay Live Mode with signed webhook URL `https://rooproom.com/api/v1/payments/webhook`.
