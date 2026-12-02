# ROOPROOM — REST API Documentation (`/api/v1`)

Base URL: `http://localhost:4000/api/v1`

## 1. Authentication (`/auth`)
- `POST /auth/register` — Register customer account (`name`, `email`, `phone`, `password`)
- `POST /auth/login` — Login via email or phone + password -> returns JWT access token & refresh token
- `POST /auth/refresh` — Rotate refresh token
- `POST /auth/logout` — Revoke refresh token
- `GET /auth/me` — Current authenticated user with roles & permissions

## 2. Public Storefront & Catalogue (`/catalogue`)
- `GET /catalogue/home` — Storefront homepage payload (categories, new arrivals, best sellers, featured collections, hero/promo settings)
- `GET /catalogue/products` — Search, filter (`category`, `minPrice`, `maxPrice`, `colour`, `inStock`, `tag`), sort (`newest`, `price_asc`, `price_desc`, `popular`, `best_selling`), paginate
- `GET /catalogue/products/:slug` — Full product details, images, variants, stock, approved reviews, related products
- `GET /catalogue/categories` — Active categories with product counts
- `POST /catalogue/pincode-check` — Validate Indian 6-digit PIN code delivery availability, estimated days & shipping fee
- `POST /catalogue/newsletter` — Subscribe email to newsletter
- `GET /catalogue/sitemap.xml` — Dynamic XML sitemap
- `GET /catalogue/feeds/meta.csv` — Meta / Google Shopping product feed CSV

## 3. Cart & Checkout (`/cart`, `/orders`, `/payments`)
- `GET /cart` — Get or initialize cart (`x-cart-session` or user auth)
- `POST /cart/items` — Add product/variant (including standard customisation payload)
- `PATCH /cart/items/:itemId` — Update quantity
- `DELETE /cart/items/:itemId` — Remove item
- `POST /cart/apply-coupon` — Validate & apply coupon
- `POST /orders/checkout` — Transactional checkout: validates stock, reserves inventory, computes taxes & shipping, creates Order + Payment intent
- `POST /payments/create-intent` — Create Razorpay / Sandbox payment order for an Order or approved Customisation Quotation
- `POST /payments/webhook` — Signed webhook (`x-razorpay-signature` / HMAC-SHA256) idempotent verification, marks payment `PAID`, commits inventory reservation, creates affiliate conversion
- `POST /payments/sandbox-confirm` — **Dev/Sandbox only** (disabled when `PAYMENT_MODE=live`): computes server-side HMAC signature and dispatches through the real webhook verifier to test end-to-end payment verification without faking production state

## 4. Customer Account (`/account`)
- `GET /account/profile` & `PATCH /account/profile`
- `GET /account/addresses`, `POST /account/addresses`, `PATCH /account/addresses/:id`, `DELETE /account/addresses/:id`
- `GET /account/wishlist`, `POST /account/wishlist`, `DELETE /account/wishlist/:productId`
- `GET /account/orders`, `GET /account/orders/:orderNumber`
- `POST /account/orders/:orderNumber/return` — Submit return/refund request
- `POST /account/reviews` — Submit product review

## 5. Customisation (`/customisations`)
- `GET /customisations/options` — Flow 1 standard customisation options (fabrics, colours, charms, gift wrap, pricing)
- `POST /customisations/requests` — Flow 2 custom request submission (with optional reference image upload)
- `GET /customisations/requests/mine` — Customer's customisation requests & quotations
- `POST /customisations/requests/:id/approve` — Customer approves quotation -> moves to `Payment Pending`

## 6. Affiliate & Creator System (`/affiliates`)
- `POST /affiliates/apply` — Creator application
- `POST /affiliates/track-click` — Public click tracker (`?ref=code`)
- `GET /affiliates/dashboard` — Approved creator stats, links, clicks, conversions, commissions, payouts

## 7. Admin Panel (`/admin`) — Requires Admin/Staff RBAC
- `GET /admin/dashboard` — KPIs, revenue series, channel sales, top products, low stock (supports date presets & custom range)
- `CRUD /admin/products`, `POST /admin/products/:id/archive`, `POST /admin/products/:id/variants`
- `CRUD /admin/categories`
- `GET /admin/inventory`, `POST /admin/inventory/adjust`, `GET /admin/inventory/movements`
- `GET /admin/orders`, `PATCH /admin/orders/:id/status`, `POST /admin/orders/:id/shipment`, `POST /admin/orders/:id/refund`, `GET /admin/orders/:id/invoice`
- `GET /admin/payments`, `POST /admin/payments/:id/reconcile`
- `GET /admin/customers`, `GET /admin/customers/:id`
- `GET /admin/custom-requests`, `PATCH /admin/custom-requests/:id`, `POST /admin/custom-requests/:id/quote`
- `GET /admin/affiliates`, `PATCH /admin/affiliates/:id/status`, `POST /admin/affiliates/commissions/:id/approve`, `POST /admin/affiliates/:id/payout`, `POST /admin/affiliates/manual-attribution`
- `CRUD /admin/coupons`, `GET /admin/campaigns`, `POST /admin/campaigns`
- `GET /admin/channels`, `POST /admin/channels/:code/mappings`, `GET /admin/channels/:code/export-products.csv`, `POST /admin/channels/:code/import-orders.csv`, `POST /admin/channels/:code/manual-order`, `POST /admin/channels/:code/sync`
- `GET /admin/reviews`, `PATCH /admin/reviews/:id`
- `GET /admin/reports/summary`, `GET /admin/reports/profitability`, `GET /admin/reports/export.csv`
- `GET /admin/notifications`, `PATCH /admin/notifications/:id/read`
- `GET /admin/settings`, `PATCH /admin/settings`
- `GET /admin/staff`, `POST /admin/staff`, `PATCH /admin/staff/:id/role`, `GET /admin/audit-logs`
