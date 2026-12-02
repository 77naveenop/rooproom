# ROOPROOM — PostgreSQL Database Design

## Core Domains & Relationships (40+ Tables)

### 1. Identity, RBAC & Customer Profiles
- `users` (`id`, `email`, `phone`, `passwordHash`, `name`, `status`, `emailVerified`, `createdAt`, `updatedAt`)
- `roles` (`id`, `name`, `slug`, `description`, `isSystem`)
- `permissions` (`id`, `code`, `module`, `description`)
- `role_permissions` (`roleId`, `permissionId`)
- `user_roles` (`userId`, `roleId`)
- `customer_profiles` (`id`, `userId`, `defaultCurrency`, `marketingOptIn`, `notes`, `loyaltyTier`)
- `addresses` (`id`, `userId`, `label`, `recipientName`, `phone`, `line1`, `line2`, `city`, `state`, `postalCode`, `country`, `isDefault`)
- `refresh_tokens` (`id`, `userId`, `tokenHash`, `expiresAt`, `revokedAt`)

### 2. Central Product Catalogue & Merchandising
- `categories` (`id`, `name`, `slug`, `description`, `imageUrl`, `parentId`, `sortOrder`, `isActive`)
- `products` (`id`, `sku`, `barcode`, `name`, `slug`, `shortDescription`, `description`, `materialCare`, `categoryId`, `baseCostPrice`, `sellingPrice`, `mrp`, `compareAtPrice`, `taxRate`, `hsnCode`, `weightGrams`, `lengthCm`, `widthCm`, `heightCm`, `tags`, `seoTitle`, `seoDescription`, `status` [`DRAFT`|`ACTIVE`|`ARCHIVED`], `isFeatured`, `isNewArrival`, `isBestSeller`, `isSampleData`)
- `product_images` (`id`, `productId`, `url`, `altText`, `sortOrder`, `isPrimary`)
- `product_variants` (`id`, `productId`, `sku`, `title`, `colorName`, `colorHex`, `size`, `pattern`, `costPrice`, `sellingPrice`, `mrp`, `weightGrams`, `isActive`)

### 3. Centralised Inventory & Reservations
- `inventory_locations` (`id`, `code`, `name`, `address`, `isDefault`, `isActive`)
- `inventory` (`id`, `locationId`, `productId`, `variantId`, `availableQty`, `reservedQty`, `damagedQty`, `safetyStock`, `reorderLevel`)
- `inventory_movements` (`id`, `inventoryId`, `type` [`RESTOCK`|`SALE`|`RESERVE`|`RELEASE`|`DAMAGE`|`ADJUSTMENT`|`RETURN`], `quantityDelta`, `referenceType`, `referenceId`, `note`, `createdById`, `createdAt`)
- `inventory_reservations` (`id`, `inventoryId`, `cartId`, `orderId`, `quantity`, `status` [`ACTIVE`|`COMMITTED`|`RELEASED`|`EXPIRED`], `expiresAt`)

### 4. Cart, Orders, Payments, Refunds, Shipments, Returns
- `carts` (`id`, `userId`, `sessionToken`, `couponCode`, `affiliateCode`, `updatedAt`)
- `cart_items` (`id`, `cartId`, `productId`, `variantId`, `quantity`, `customisationJson`, `unitPrice`)
- `orders` (`id`, `orderNumber`, `externalOrderId`, `salesChannelId`, `userId`, `customerName`, `customerEmail`, `customerPhone`, `shippingAddressJson`, `billingAddressJson`, `subtotal`, `discountAmount`, `taxAmount`, `shippingCharge`, `marketplaceFee`, `gatewayFee`, `totalAmount`, `costOfGoods`, `packagingCost`, `status`, `paymentStatus`, `affiliateId`, `couponId`, `attributionSource`, `utmJson`, `notes`, `placedAt`)
- `order_items` (`id`, `orderId`, `productId`, `variantId`, `sku`, `title`, `variantTitle`, `quantity`, `unitPrice`, `unitCost`, `discountAmount`, `taxAmount`, `lineTotal`, `customisationJson`)
- `payments` (`id`, `orderId`, `customRequestId`, `gateway`, `gatewayOrderId`, `gatewayPaymentId`, `method`, `amount`, `currency`, `status`, `isWebhookVerified`, `gatewaySignature`, `rawPayloadJson`, `reconciledAt`, `createdAt`)
- `refunds` (`id`, `paymentId`, `orderId`, `amount`, `reason`, `status`, `gatewayRefundId`, `processedById`, `createdAt`)
- `shipments` (`id`, `orderId`, `courierProvider`, `courierName`, `trackingNumber`, `trackingUrl`, `weightGrams`, `status`, `shippedAt`, `deliveredAt`)
- `returns` (`id`, `orderId`, `userId`, `reason`, `status`, `pickupStatus`, `refundAmount`, `adminNotes`, `createdAt`)

### 5. Customer Experience, Coupons & Customisation
- `coupons` (`id`, `code`, `description`, `discountType` [`PERCENT`|`FIXED`], `discountValue`, `minOrderAmount`, `maxDiscount`, `usageLimit`, `usedCount`, `startsAt`, `endsAt`, `isActive`, `affiliateId`)
- `reviews` (`id`, `productId`, `userId`, `orderId`, `rating`, `title`, `comment`, `status` [`PENDING`|`APPROVED`|`REJECTED`], `createdAt`)
- `wishlists` (`id`, `userId`, `createdAt`)
- `wishlist_items` (`id`, `wishlistId`, `productId`, `variantId`, `createdAt`)
- `custom_requests` (`id`, `requestNumber`, `userId`, `customerName`, `email`, `mobile`, `productType`, `preferredColour`, `fabricPreference`, `designPreference`, `quantity`, `occasion`, `budgetRange`, `notes`, `status`, `estimatedDeliveryDate`, `adminNotes`, `createdAt`, `updatedAt`)
- `custom_request_attachments` (`id`, `customRequestId`, `fileName`, `fileUrl`, `mimeType`, `sizeBytes`)
- `quotations` (`id`, `customRequestId`, `quotedAmount`, `breakdownJson`, `validUntil`, `notes`, `status` [`SENT`|`APPROVED`|`REJECTED`|`EXPIRED`], `createdById`, `createdAt`)

### 6. Omnichannel Commerce
- `sales_channels` (`id`, `code`, `name`, `type`, `integrationMethod`, `status`, `configJson`, `lastSyncedAt`)
- `channel_accounts` (`id`, `salesChannelId`, `accountName`, `externalStoreId`, `credentialsMetaJson`, `status`)
- `channel_product_mappings` (`id`, `salesChannelId`, `productId`, `variantId`, `externalListingId`, `externalSku`, `channelTitle`, `channelDescription`, `channelPrice`, `allocatedStock`, `listingStatus`, `lastSyncedAt`)
- `channel_orders` (`id`, `salesChannelId`, `orderId`, `externalOrderId`, `rawOrderJson`, `importedAt`)
- `channel_sync_logs` (`id`, `salesChannelId`, `syncType`, `direction`, `status`, `itemsProcessed`, `itemsFailed`, `errorSummary`, `detailsJson`, `startedAt`, `finishedAt`)

### 7. Affiliate & Creator Marketing
- `affiliates` (`id`, `userId`, `displayName`, `handle`, `platform`, `email`, `phone`, `referralCode`, `commissionRate`, `status` [`PENDING`|`APPROVED`|`REJECTED`|`SUSPENDED`], `payoutDetailsJson`, `createdAt`)
- `affiliate_links` (`id`, `affiliateId`, `campaignId`, `productId`, `slug`, `targetUrl`, `utmSource`, `utmMedium`, `utmCampaign`)
- `affiliate_clicks` (`id`, `affiliateId`, `affiliateLinkId`, `visitorHash`, `ipHash`, `userAgent`, `referer`, `createdAt`)
- `affiliate_conversions` (`id`, `affiliateId`, `orderId`, `attributionModel`, `attributedAmount`, `status`, `createdAt`)
- `affiliate_commissions` (`id`, `affiliateId`, `conversionId`, `orderId`, `orderAmount`, `commissionRate`, `commissionAmount`, `status` [`PENDING`|`ELIGIBLE`|`APPROVED`|`PAID`|`VOIDED`], `eligibleAt`)
- `affiliate_payouts` (`id`, `affiliateId`, `amount`, `referenceNumber`, `method`, `status`, `notes`, `paidAt`, `createdAt`)

### 8. Marketing, Notifications, Audit & Settings
- `marketing_campaigns` (`id`, `name`, `channel`, `utmCampaign`, `budget`, `startsAt`, `endsAt`, `status`)
- `newsletter_subscribers` (`id`, `email`, `source`, `subscribedAt`)
- `notifications` (`id`, `userId`, `audience` [`ADMIN`|`CUSTOMER`|`AFFILIATE`], `title`, `message`, `type`, `isRead`, `link`, `createdAt`)
- `audit_logs` (`id`, `actorUserId`, `action`, `entityType`, `entityId`, `beforeJson`, `afterJson`, `ipAddress`, `createdAt`)
- `settings` (`key`, `valueJson`, `group`, `updatedAt`)
