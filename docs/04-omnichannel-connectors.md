# ROOPROOM — Omnichannel Connector Architecture

## Design Principles
1. Every sales channel implements the common `IMarketplaceConnector` contract in `backend/src/modules/omnichannel/connectors/connector.interface.ts`.
2. Core product, inventory, and order domains never import marketplace-specific logic directly; they dispatch through `OmnichannelService`.
3. Channels without live partner API credentials operate cleanly via `Manual Workflow` or `Pending Setup` states with real CSV product/inventory export and CSV order import + idempotent deduplication (`externalOrderId` + `salesChannelId`).
4. Never fabricate external API success or fake live synchronisations.

## Supported Channels & Integration Status
| Channel | Code | Integration Method | Live Sync Requirement | Built-in Capabilities |
|---|---|---|---|---|
| ROOPROOM Website | `website` | Native Internal Storefront | Active out of the box | Full catalogue, real-time inventory reservation, checkout |
| Amazon India | `amazon` | SP-API Adapter + CSV Fallback | `AMAZON_LWA_CLIENT_ID`, `AMAZON_LWA_CLIENT_SECRET`, `AMAZON_REFRESH_TOKEN` | Listing map, SKU price/stock CSV export, order CSV import, SP-API connector contract |
| Flipkart | `flipkart` | Seller API Adapter + CSV Fallback | `FLIPKART_APP_ID`, `FLIPKART_APP_SECRET` | Listing map, CSV export/import, Seller API adapter contract |
| Meesho | `meesho` | Supplier CSV Workflow | Partner onboarding | Bulk catalogue CSV export, order CSV import, reconciliation |
| Blinkit | `blinkit` | Quick-Commerce Feed + CSV | Brand partner onboarding | Dark-store inventory feed export, listing map, order import |
| Zepto | `zepto` | Quick-Commerce Feed + CSV | Brand partner onboarding | Dark-store inventory feed export, listing map, order import |
| Instagram / Facebook | `meta` | Meta Commerce Feed + UTM | `META_ACCESS_TOKEN`, `META_CATALOG_ID` | Google/Meta product XML/CSV feed, social referral UTM tracking |
| Affiliate Network | `affiliate` | First-party Referral Engine | Active out of the box | `?ref=` click tracking, coupon attribution, commission ledger |
