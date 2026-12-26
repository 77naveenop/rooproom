process.env.PRISMA_CLIENT_ENGINE_TYPE = 'binary';
process.env.PRISMA_CLI_QUERY_ENGINE_TYPE = 'binary';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';
import { env } from '../src/config/env';

if (typeof globalThis.CustomEvent === 'undefined') {
  (globalThis as Record<string, unknown>).CustomEvent = class CustomEvent<T = unknown> extends Event {
    detail: T | null;
    constructor(type: string, params?: CustomEventInit<T>) {
      super(type, params);
      this.detail = params?.detail ?? null;
    }
  };
}

let pg: PGlite;
let pgServer: PGLiteSocketServer;
const app = createApp();

describe('ROOPROOM E-Commerce & Omnichannel Integration Suite', () => {
  let customerToken = '';
  let adminToken = '';
  let sampleProductId = '';
  let sampleVariantId = '';
  let sampleVariantSku = '';
  const sessionHeader = `test-sess-${Date.now()}`;

  beforeAll(async () => {
    const dataDir = path.resolve(__dirname, '../../database/.pglite-data');
    pg = new PGlite(dataDir);
    await pg.waitReady;
    pgServer = new PGLiteSocketServer({
      db: pg,
      port: 5432,
      host: '127.0.0.1',
      maxConnections: 25,
    });
    await pgServer.start();
    await prisma.$connect();
    await prisma.inventory.updateMany({
      where: { availableQty: { lt: 20 } },
      data: { availableQty: 30, reservedQty: 0 },
    });
  }, 30000);

  afterAll(async () => {
    await prisma.$disconnect();
    await pgServer?.stop();
    await pg?.close();
  });

  it('serves health endpoint and seeded 15 sample products across 5 categories', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const home = await request(app).get('/api/v1/catalogue/home');
    expect(home.status).toBe(200);
    expect(home.body.categories.length).toBeGreaterThanOrEqual(5);

    const shop = await request(app).get('/api/v1/catalogue/products?limit=20');
    expect(shop.status).toBe(200);
    expect(shop.body.items.length).toBeGreaterThanOrEqual(15);

    const first = shop.body.items.find((p: any) => p.variants?.length > 0) || shop.body.items[0];
    sampleProductId = first.id;
    sampleVariantId = first.variants[0].id;
    sampleVariantSku = first.variants[0].sku;
  });

  it('enforces RBAC: rejects customer on /admin and grants owner admin', async () => {
    const custLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'meera@example.com',
      password: 'RooproomUser@2026',
    });
    expect(custLogin.status).toBe(200);
    customerToken = custLogin.body.accessToken;

    const denied = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(denied.status).toBe(403);

    const admLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: 'owner@rooproom.com',
      password: 'RooproomAdmin@2026',
    });
    expect(admLogin.status).toBe(200);
    adminToken = admLogin.body.accessToken;

    const allowed = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.kpis.totalProducts).toBeGreaterThanOrEqual(15);
  });

  it('runs transactional cart, checkout reservation, signed webhook verification, and affiliate commission', async () => {
    const addRes = await request(app)
      .post('/api/v1/cart/items')
      .set('x-cart-session', sessionHeader)
      .send({
        productId: sampleProductId,
        variantId: sampleVariantId,
        quantity: 2,
        affiliateCode: 'KAVYA10',
      });
    expect(addRes.status).toBe(201);
    expect(addRes.body.cart.summary.itemCount).toBe(2);

    const checkoutRes = await request(app)
      .post('/api/v1/orders/checkout')
      .set('x-cart-session', sessionHeader)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        customerName: 'Meera Nair',
        customerEmail: 'meera@example.com',
        customerPhone: '+919800000002',
        shippingAddress: {
          line1: '24 Lotus Enclave',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560038',
          country: 'India',
        },
        affiliateCode: 'KAVYA10',
      });
    expect(checkoutRes.status).toBe(201);
    const orderNumber = checkoutRes.body.order.orderNumber;
    expect(checkoutRes.body.order.status).toBe('PENDING_PAYMENT');

    const intentRes = await request(app)
      .post('/api/v1/payments/create-intent')
      .send({ orderNumber, method: 'upi' });
    expect(intentRes.status).toBe(201);
    const { gatewayOrderId, amountPaise } = intentRes.body;

    // Reject forged webhook signature
    const badWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', 'invalid_sig')
      .send({ payload: { payment: { entity: { id: 'pay_bad', order_id: gatewayOrderId, amount: amountPaise } } } });
    expect(badWebhook.status).toBe(403);

    // Accept valid HMAC-SHA256 webhook & test idempotency
    const payload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_test_${Date.now()}`,
            order_id: gatewayOrderId,
            method: 'upi',
            amount: amountPaise,
          },
        },
      },
    };
    const raw = JSON.stringify(payload);
    const sig = crypto.createHmac('sha256', env.razorpayWebhookSecret).update(raw).digest('hex');

    const okWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', sig)
      .set('Content-Type', 'application/json')
      .send(raw);
    expect(okWebhook.status).toBe(200);
    expect(okWebhook.body.status).toBe('PAID');

    const replayWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', sig)
      .set('Content-Type', 'application/json')
      .send(raw);
    expect(replayWebhook.status).toBe(200);
    expect(replayWebhook.body.idempotent).toBe(true);

    const verifiedOrder = await request(app)
      .get(`/api/v1/orders/${orderNumber}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(verifiedOrder.body.order.status).toBe('PAID');
  });

  it('handles customisation request -> admin quotation -> customer approval', async () => {
    const reqRes = await request(app)
      .post('/api/v1/customisations/requests')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        customerName: 'Meera Nair',
        email: 'meera@example.com',
        mobile: '+919800000002',
        productType: 'Bridesmaid Scrunchie Box',
        preferredColour: 'Dusty Rose & Gold',
        fabricPreference: 'Banarasi Brocade',
        designPreference: 'Set of 5 matching pieces',
        quantity: 5,
      });
    expect(reqRes.status).toBe(201);
    const crId = reqRes.body.customRequest.id;

    const quoteRes = await request(app)
      .post(`/api/v1/admin/custom-requests/${crId}/quote`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ quotedAmount: 1450, notes: 'Includes gift boxes' });
    expect(quoteRes.status).toBe(201);
    expect(quoteRes.body.customRequest.status).toBe('QUOTATION_SENT');

    const approveRes = await request(app)
      .post(`/api/v1/customisations/requests/${crId}/approve`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.customRequest.status).toBe('PAYMENT_PENDING');
  });

  it('exports channel CSV and idempotently imports external marketplace orders', async () => {
    const csvExport = await request(app)
      .get('/api/v1/admin/channels/amazon/export-products.csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvExport.status).toBe(200);
    expect(csvExport.text).toContain('internal_sku');

    const extId = `AMZ-TEST-${Date.now()}`;
    const csvPayload = `external_order_id,customer_name,sku,quantity,unit_price,marketplace_fee,payment_status\n${extId},Riya Verma,${sampleVariantSku},1,299,35,PAID`;

    const import1 = await request(app)
      .post('/api/v1/admin/channels/amazon/import-orders.csv')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csvText: csvPayload });
    expect(import1.status).toBe(201);
    expect(import1.body.imported).toBe(1);

    const import2 = await request(app)
      .post('/api/v1/admin/channels/amazon/import-orders.csv')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csvText: csvPayload });
    expect(import2.status).toBe(201);
    expect(import2.body.skippedDuplicates).toBe(1);
  });

  it('uploads product picture persistently and serves immutable media URL', async () => {
    // 1x1 valid PNG pixel
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );

    const denied = await request(app)
      .post('/api/v1/admin/media/upload')
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('file', pngBytes, { filename: 'swatch.png', contentType: 'image/png' });
    expect(denied.status).toBe(403);

    const uploaded = await request(app)
      .post('/api/v1/admin/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', pngBytes, { filename: 'swatch.png', contentType: 'image/png' });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.url).toMatch(/^\/api\/v1\/catalogue\/media\/med_/);

    const uploadedMulti = await request(app)
      .post('/api/v1/admin/media/upload-multiple')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('files', pngBytes, { filename: 'angle1.png', contentType: 'image/png' })
      .attach('files', pngBytes, { filename: 'angle2.png', contentType: 'image/png' });
    expect(uploadedMulti.status).toBe(201);
    expect(uploadedMulti.body.urls.length).toBe(2);

    const served = await request(app).get(uploaded.body.url);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toContain('image/png');
    expect(served.headers['cache-control']).toContain('immutable');
    expect(Buffer.compare(served.body, pngBytes)).toBe(0);

    const sku = `RR-RING-${Date.now()}`;
    const createdProd = await request(app)
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku,
        name: 'Golden Glow – 3-Piece Earring Collection',
        slug: sku.toLowerCase(),
        description:
          'Add a touch of timeless elegance to your everyday style.\n\n• Classic Gold Ball Studs\n• Textured Statement Studs\n• Chunky Gold Hoops',
        brand: 'RoopRoom',
        style: 'Minimal • Modern • Elegant',
        highlights: '• Elegant gold-tone finish\n• Three versatile earring styles',
        categoryName: 'Earrings',
        baseCostPrice: 120,
        sellingPrice: 349,
        imageUrls: [uploaded.body.url, ...uploadedMulti.body.urls],
        initialStock: 1,
      });
    expect(createdProd.status).toBe(201);
    expect(createdProd.body.product.name).toBe('Golden Glow – 3-Piece Earring Collection');

    const detail = await request(app).get(`/api/v1/catalogue/products/${sku.toLowerCase()}`);
    expect(detail.status).toBe(200);
    expect(detail.body.product.inStock).toBe(true);
    expect(detail.body.product.totalStock).toBe(1);
    expect(detail.body.product.images.length).toBe(3);
    expect(detail.body.product.brand).toBe('RoopRoom');
    expect(detail.body.product.style).toBe('Minimal • Modern • Elegant');
    expect(detail.body.product.highlights).toEqual([
      'Elegant gold-tone finish',
      'Three versatile earring styles',
    ]);

    const createdId = createdProd.body.product.id;
    const incStock = await request(app)
      .post(`/api/v1/admin/products/${createdId}/stock`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ quantityDelta: 4 });
    expect(incStock.status).toBe(200);
    expect(incStock.body.availableQty).toBe(5);

    const setStock = await request(app)
      .patch(`/api/v1/admin/products/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stockQty: 8 });
    expect(setStock.status).toBe(200);

    const updatedDetail = await request(app).get(`/api/v1/catalogue/products/${sku.toLowerCase()}`);
    expect(updatedDetail.status).toBe(200);
    expect(updatedDetail.body.product.totalStock).toBe(8);
    expect(updatedDetail.body.product.inStock).toBe(true);
    const archived = await request(app)
      .post(`/api/v1/admin/products/${createdId}/archive`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(archived.status).toBe(200);
    expect(archived.body.product.status).toBe('ARCHIVED');

    const deletedProd = await request(app)
      .delete(`/api/v1/admin/products/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deletedProd.status).toBe(200);
    expect(deletedProd.body.deleted).toBe(true);
  });

  it('uses the latest product image for category pictures on storefront and admin', async () => {
    const uniqueSuffix = Date.now();
    const olderSku = `RR-CAT-OLD-${uniqueSuffix}`;
    const newerSku = `RR-CAT-NEW-${uniqueSuffix}`;
    const categoryName = `CatImg-${uniqueSuffix}`;

    const olderImg = 'https://example.com/older-product.jpg';
    const newerImg = 'https://example.com/newer-product.jpg';

    const olderProd = await request(app)
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: olderSku,
        name: 'Older Ring',
        slug: olderSku.toLowerCase(),
        description: 'Older product in category',
        categoryName,
        baseCostPrice: 50,
        sellingPrice: 199,
        imageUrls: [olderImg],
        initialStock: 2,
      });
    expect(olderProd.status).toBe(201);

    const newerProd = await request(app)
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: newerSku,
        name: 'Newer Ring',
        slug: newerSku.toLowerCase(),
        description: 'Latest product in category',
        categoryName,
        baseCostPrice: 60,
        sellingPrice: 249,
        imageUrls: [newerImg],
        initialStock: 2,
      });
    expect(newerProd.status).toBe(201);

    const [catRes, homeRes, adminCatRes] = await Promise.all([
      request(app).get('/api/v1/catalogue/categories'),
      request(app).get('/api/v1/catalogue/home'),
      request(app).get('/api/v1/admin/categories').set('Authorization', `Bearer ${adminToken}`),
    ]);

    expect(catRes.status).toBe(200);
    expect(homeRes.status).toBe(200);
    expect(adminCatRes.status).toBe(200);

    const storeCat = catRes.body.categories.find((c: any) => c.name === categoryName);
    const homeCat = homeRes.body.categories.find((c: any) => c.name === categoryName);
    const adminCat = adminCatRes.body.categories.find((c: any) => c.name === categoryName);

    expect(storeCat?.imageUrl).toBe(newerImg);
    expect(homeCat?.imageUrl).toBe(newerImg);
    expect(adminCat?.imageUrl).toBe(newerImg);

    await request(app)
      .delete(`/api/v1/admin/products/${olderProd.body.product.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    await request(app)
      .delete(`/api/v1/admin/products/${newerProd.body.product.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
  });
});
