# ROOPROOM — Complete End-to-End Testing Scenarios

Use this checklist to verify every customer, creator, omnichannel, and business-owner workflow after adding your real 2–3 products.

---

## 1. Storefront & Catalogue Discovery
- **Homepage (`/`)**:
  - Verify top navbar (Left: Bag + desktop links, Center: ROOPROOM crest + brand text, Right: Login/Register + Sidebar toggle) and the search bar directly below the navbar on both desktop and mobile (`375px` width, zero horizontal scroll).
  - Verify categories, New Arrivals, and Best Sellers display your newly added products with accurate INR pricing and stock.
  - Test Newsletter subscription at bottom of homepage -> check Admin **Marketing & Coupons** subscriber list.
- **Shop & Filters (`/shop`)**:
  - Search by product name, SKU, or tag from the top search bar.
  - Filter by Category, Min/Max Price, Colour swatch, and *In stock only*.
  - Sort by *Newest*, *Best Selling*, *Popularity*, *Price: Low to High*, and *Price: High to Low*.
- **Product Details (`/products/:slug`)**:
  - Switch between variants/colours and confirm SKU and available stock update.
  - Run the **PIN Code Delivery Checker** (try a valid 6-digit PIN like `302001` or `560038`, and an invalid one like `01234` to verify validation).
  - Test **Wishlist** heart icon (redirects to `/login` if signed out; saves/removes when signed in).

---

## 2. Cart, Coupons & Checkout Flow (Sandbox Payment Verification)
1. **Guest & Logged-in Bag**:
   - Click **Quick Add** on a product -> verify bag drawer opens with accurate subtotal and free-shipping progress bar (`₹799` threshold).
   - Update quantity (`+` / `-`) -> try exceeding available stock to verify stock guard error (`INSUFFICIENT_STOCK`).
2. **Coupons**:
   - Create a real coupon (e.g., `LAUNCH10`) in **Admin → Marketing & Coupons**.
   - Apply it on `/cart` -> verify discount calculation, then test removing it.
3. **Checkout & Inventory Reservation (`/checkout`)**:
   - Complete the delivery form (test PIN validation and required field errors).
   - Select UPI / Card / Netbanking (sandbox mode) -> submit.
   - Verify:
     - Order confirmation screen displays order number (`RR-2026-...`) and `PAID` status.
     - Product stock in **Admin → Inventory** decreased permanently and a `RESERVE` + `SALE` audit movement exists.
     - New order appears in **Admin → Orders** and **Customer `/account` → Orders & Tracking**.
     - Negative test: Calling `POST /api/v1/payments/webhook` with an invalid `x-razorpay-signature` is rejected with `403 Forbidden`.

---

## 3. Customer Account & Self-Service (`/account`)
- Register a fresh customer account at `/register`.
- Add & save a shipping address under **Saved Addresses**.
- View placed orders under **Orders & Tracking**.
- Submit a product review on `/products/:slug` -> confirm it appears and can be moderated (`Approved` / `Hidden`) in **Admin → Reviews**.
- Test **Security / Password** tab to change password, sign out, and sign back in with the new password.
- Once an order status is updated to `DELIVERED` in Admin, verify the customer can submit **Request Return / Refund**.

---

## 4. Bespoke Customisation Flow (`/customise`)
- **Flow 1 — Standard Customiser**:
  - Pick base style, fabric, colour, finishing, and gift initials -> verify live price recalculation -> add personalised item to bag and checkout.
- **Flow 2 — Custom Quote Request**:
  - Submit a custom request on `/customise?mode=request` (with an optional reference image).
  - In **Admin → Customisation Requests**: inspect the request, send a quotation (price + ETA + note) -> status becomes `QUOTATION_SENT`.
  - In Customer **`/account` → Customisation Requests**: click **Approve & Pay Quote** -> verify sandbox payment updates status to `PAID` and Admin can move it to `IN_PRODUCTION → DISPATCHED → COMPLETED`.

---

## 5. Business-Owner Admin Panel (`/admin`)
- **RBAC Guard**: Confirm a normal customer account cannot access `/admin` or `/api/v1/admin/*` (`403 Forbidden`).
- **Products & Variants (`/admin/products`)**: Create your 2–3 real products, edit price/description, toggle `ACTIVE` / `DRAFT`, and test **Archive** (verify archived products disappear from `/shop` while preserving historical orders).
- **Inventory (`/admin/inventory`)**: Perform a `RESTOCK` adjustment -> verify stock count updates and movement log records your user + note.
- **Orders & Shipping (`/admin/orders`)**: Filter by channel/status, add a shipment (courier + tracking number), download HTML invoice, and test refund on a paid order.
- **Reports & Analytics (`/admin/reports`)**: Verify date filters (`Today`, `7d`, `30d`, `Month`, `Custom`), channel profitability breakdown, and **Export CSV Report**.
- **Settings & Staff (`/admin/settings`, `/admin/staff`)**: Update a store setting (e.g., free shipping threshold) and inspect **Audit Logs**.

---

## 6. Omnichannel & Marketplace Workflows (`/admin/channels`)
- Verify all 8 channels show honest integration status (`CONNECTED`, `PENDING_SETUP`, or `MANUAL_WORKFLOW`).
- Click **Check Sync** on Amazon/Flipkart -> confirm it logs status honestly without faking a live marketplace sync.
- Click **Export CSV** for Amazon/Meesho/Blinkit -> verify your 2–3 real products export with accurate SKUs, prices, and stock.
- Test **Import External Orders (CSV)** using one of your real SKUs:
  - First import -> `imported: 1`, central inventory decrements by ordered quantity, order appears under that marketplace channel.
  - Re-import the exact same `external_order_id` -> `skippedDuplicates: 1` (idempotency prevents double-counting stock or revenue).

---

## 7. Creator & Affiliate System (`/affiliate`, `/admin/affiliates`)
1. Submit a creator application at `/affiliate` -> approve it in **Admin → Affiliates & Creators**.
2. Open an incognito browser to `https://www.rooproom.com/?ref=<CODE>` -> verify click count increments on the creator's dashboard.
3. Place a checkout order in that browser -> verify conversion & `PENDING` commission appear in both Creator Dashboard and Admin Affiliates.
4. Approve the commission and mark payout paid with a UTR reference -> verify status updates to `PAID`.
5. Negative test: Cancel a pending/unfulfilled affiliate order in Admin -> verify the commission automatically moves to `VOIDED`.
