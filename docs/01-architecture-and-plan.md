# ROOPROOM — Architecture, Sitemap & Implementation Plan

> "Make Room for Style." / "Style that feels like you."

## 1. Requirements Analysis

ROOPROOM is a production-oriented, omnichannel D2C + marketplace women's accessories platform rooted in Indian aesthetics and contemporary everyday fashion.

Core business pillars:
1. **Customer-Facing Boutique Storefront**: Mobile-first, editorial storefront (Warm Ivory `#F8F5F0`, Soft Sand `#EAE2D8`, Dusty Rose `#D8B7B0`, Terracotta Brown `#8B6255`, Champagne Gold `#D3B77D`, Deep Espresso `#352D2B`, typography `Cormorant Garamond` + `DM Sans`) supporting product discovery, variant selection, PIN code check, wishlist, cart, coupons, Indian payment gateway checkout (with signed webhook verification), and customer self-service.
2. **Business-Owner Admin Dashboard**: Complete operations control center (17 modules: Dashboard, Products, Categories, Inventory, Orders, Payments, Customers, Customisation Requests, Affiliates & Creators, Marketing & Coupons, Sales Channels, Shipping, Reviews, Reports & Analytics, Notifications, Settings, User & Staff Management) backed by PostgreSQL, RBAC, and audit logs.
3. **Customisation & Personalised Orders**:
   - Flow 1 (Standard Customisation): Predefined options with deterministic pricing added straight to cart.
   - Flow 2 (Custom Request): Customer brief + reference upload -> `Submitted -> Under Review -> Quotation Sent -> Customer Approved -> Payment Pending -> Paid -> In Production -> Dispatched -> Completed`.
4. **Affiliate & Creator Marketing System**: Creator onboarding & approval, unique referral links (`?ref=code`) & coupon codes, first-party click/conversion attribution, configurable attribution window & return/settlement holding period, fraud/self-referral guards, commission approval & payout tracking.
5. **Omnichannel Commerce Architecture**: Centralised catalogue, inventory reservations & safety stock, channel-specific pricing & external listing IDs, modular `MarketplaceConnector` adapters (Website, Amazon, Flipkart, Meesho, Blinkit, Zepto, Instagram/Facebook, Affiliate Network), idempotent order import, CSV product/inventory export and order import for channels without direct APIs, and channel profitability reporting (distinguishing estimated vs settled amounts).

---

## 2. Technical Architecture

```
/rooproom
  /frontend          # React 18 + TypeScript + Vite + Tailwind CSS + React Router + TanStack Query + RHF + Zod
  /backend           # Node.js + TypeScript + Express (modular domain architecture) + Prisma Client + Zod + JWT + BullMQ-ready job queue
  /database          # Prisma schema (PostgreSQL), migrations, seed scripts, local dev PGlite socket runner
  /docs              # Architecture, DB ERD, API reference, omnichannel guide, PROGRESS.md
  /infrastructure    # Dockerfiles, docker-compose.yml (Postgres 16, Redis 7, Backend, Frontend), nginx.conf
```

### Key Architectural Decisions
- **Backend Framework**: Modular TypeScript Express (`modules/<domain>/{controller,service,repository,routes,validation}.ts`) with clean dependency boundaries, Prisma ORM for PostgreSQL, Zod request validation, Helmet, CORS, rate limiting, and RBAC middleware. (Designed with clean controller/service/adapter boundaries matching NestJS-style modularity while staying lean and reliable on Node 18.)
- **Database**: PostgreSQL with Prisma ORM (`database/prisma/schema.prisma`). Transactions (`prisma.$transaction`) guard inventory reservations, order placement, payment reconciliation, and stock adjustments.
- **Async Jobs & Caching**: Redis + BullMQ abstraction with an in-process fallback queue when `REDIS_URL` is not configured in local dev, so notification/sync jobs run cleanly both with and without Redis.
- **File Uploads**: Storage adapter (`LocalStorageAdapter` for local `/uploads` with MIME/size validation and safe filenames, swappable to S3/R2 via env config).
- **Security**:
  - Argon2/bcrypt password hashing, short-lived JWT access tokens + refresh/session tokens, RBAC permissions matrix.
  - Signed webhook verification (`HMAC-SHA256`) for payment gateways (e.g., Razorpay) with idempotency keys.
  - No card data ever stored; admins cannot falsely mark unverified payments as gateway-verified.
  - Audit logs on sensitive product, inventory, payment, order, and role actions.

---

## 3. Page-by-Page Sitemap

### Customer Storefront
- `/` — Editorial Homepage (Announcement bar, Hero, Shop by Category, New Arrivals, Best Sellers, Customise Your Style promo, Brand Story, Social Inspiration gallery, Newsletter)
- `/shop` — Catalogue with search, category/price/colour/availability filters, sorting, pagination, quick add, wishlist toggle
- `/collections` & `/collections/:slug` — Curated seasonal/category collections
- `/products/:slug` — Product Detail Page (gallery, SKU, pricing/discount, material & care, variants, stock status, PIN code serviceability checker, Add to Cart, Buy Now, reviews, related & recently viewed)
- `/customise` — "Create Your Own with ROOPROOM" (Flow 1 Standard Customiser + Flow 2 Custom Request submission)
- `/our-story` — Editorial brand story & craft philosophy
- `/cart` & `/checkout` — Cart drawer/page, coupon application, address selection, shipping calculation, Razorpay/UPI/card checkout flow + server-verified confirmation
- `/account` — Profile, Addresses, Orders & Tracking, Wishlist, Customisation Requests (accept/pay quotes), Coupons, Reviews, Return/Refund requests
- `/affiliate` & `/affiliate/dashboard` — Creator application + approved creator dashboard (referral link, code, clicks, conversions, commissions, payouts)
- `/login`, `/register` — Customer & creator authentication
- `/policies/:type` — Shipping, Returns & Refunds, Privacy Policy, Terms & Conditions, Contact

### Business Owner Admin Panel (`/admin`)
- `/admin` — Executive Dashboard (KPIs, revenue chart, date filters, low-stock alerts, channel breakdown, recent orders, best sellers)
- `/admin/products` — Product CRUD, variants, images, SEO, channel visibility, archive/unpublish
- `/admin/categories` — Category hierarchy & merchandising order
- `/admin/inventory` — Multi-location stock, reserved/damaged counts, reorder alerts, stock movement audit
- `/admin/orders` — Omnichannel order list, channel filter, status transitions, tracking, invoice print/download, returns/refunds
- `/admin/payments` — Gateway transactions, webhook verification state, reconciliation & adjustments
- `/admin/customers` — Customer profiles, LTV, order history
- `/admin/custom-requests` — Request review, quotation builder, delivery ETA, customer communication, status workflow
- `/admin/affiliates` — Applications, approvals, commission rules, campaign links, attribution audit, payout settlement
- `/admin/marketing` — Coupons, UTM/marketing campaigns, newsletter subscribers, social product feeds
- `/admin/channels` — Sales channels, external product mappings, CSV export/import, sync logs, manual order import
- `/admin/shipping` — Courier adapters, shipments, PIN serviceability rules, tracking updates
- `/admin/reviews` — Product review moderation
- `/admin/reports` — Revenue, channel profitability (estimated vs settled), inventory valuation, CSV exports
- `/admin/notifications` — System & admin alerts
- `/admin/settings` — Store info, tax/shipping/attribution settings, consent & tracking IDs (Meta Pixel, GA4, GTM)
- `/admin/staff` — Roles, permissions & staff accounts

---

## 4. API Modules (`/api/v1`)
1. `auth` — Register, login, refresh, logout, `/me`
2. `catalogue` — Public products, categories, filters, search, PIN check, sitemap/feeds
3. `cart` — Persistent & guest cart sync, coupon preview
4. `orders` — Checkout, inventory reservation, order tracking, returns, invoices
5. `payments` — Gateway order creation, signed webhook handler (idempotent), reconciliation
6. `account` — Profile, addresses, wishlist, reviews, custom request tracking
7. `customisations` — Standard configurator options, custom request submission, admin quotation, customer approval & payment
8. `affiliates` — Application, admin approval, referral click tracking (`?ref=`), conversion & commission engine, payout workflows
9. `omnichannel` — Sales channels, product mappings, connector sync runner, CSV product/inventory export, CSV order import, manual order entry
10. `admin` — Dashboard metrics, products/variants/categories CRUD, inventory movements, orders/shipping, coupons, reports, staff/RBAC, audit logs, settings

---

## 5. Marketplace Connector Architecture
Every channel implements `IMarketplaceConnector`:
- `connect()`, `authenticate()`, `fetchProducts()`, `publishProduct()`, `updateProduct()`, `fetchOrders()`, `updateInventory()`, `fetchReturns()`, `syncOrderStatus()`, `getSyncStatus()`
- Adapters:
  - `WebsiteConnector` (native internal store)
  - `AmazonSpApiConnector` (Amazon SP-API structure + credential check + CSV fallback)
  - `FlipkartSellerConnector` (Flipkart Seller API structure + CSV fallback)
  - `MeeshoConnector` (CSV & manual workflow adapter until partner API credentials exist)
  - `BlinkitConnector` / `ZeptoConnector` (Quick-commerce catalog/inventory feed & CSV reconciliation workflow)
  - `MetaCommerceConnector` (Instagram/Facebook product feed XML/CSV + UTM/order tracking)
- All uncredentialed external channels cleanly report `Pending Setup` or `Manual Workflow` and execute real CSV export/import workflows without faking live API syncs.

---

## 6. Third-Party Credentials & MVP vs Later Scope

### Credentials Needed for Live Production Integrations
- **Payment Gateway**: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (UPI, cards, netbanking)
- **Cloud Storage (optional for prod)**: `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` (local disk storage works out of the box)
- **Email/SMS**: `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` (console/DB outbox fallback in dev)
- **Marketplaces**: Amazon SP-API LWA/AWS IAM keys, Flipkart Seller OAuth credentials, Meta Commerce Catalog ID & token, Blinkit/Zepto partner onboarding credentials
- **Shipping Aggregator**: Shiprocket / Delhivery API credentials (manual courier adapter active immediately)
- **Analytics**: `GA4_MEASUREMENT_ID`, `META_PIXEL_ID`, `GTM_CONTAINER_ID` (consent-gated)

### MVP (Phases 1–6) vs Later Enhancements (Phase 7+)
- **MVP Core**: Full storefront, 15 seeded authentic products, auth + RBAC, cart/checkout with inventory reservation & webhook-verified test payment mode (clearly labelled sandbox/test), full 17-section admin dashboard, customisation standard + custom quote workflow, omnichannel mappings + CSV import/export + sync logs, affiliate tracking & commission engine.
- **Later Production Upgrades**: Live marketplace API polling after seller onboarding, automated courier label generation via Shiprocket/Delhivery APIs, S3 CDN image pipeline, automated GST e-invoicing PDF generation.
