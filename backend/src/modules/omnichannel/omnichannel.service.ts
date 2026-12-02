import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError, NotFoundError } from '../../common/errors';
import { getConnector } from './connectors/connectors';

export interface ImportedOrderRow {
  externalOrderId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  marketplaceFee?: number;
  shippingCharge?: number;
  paymentStatus?: 'PENDING' | 'PAID';
  fulfilmentStatus?: 'PENDING_PAYMENT' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED';
  placedAt?: string;
}

export function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitLine = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = splitLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx] ?? '';
    });
    return row;
  });
}

export async function exportChannelProductsCsv(channelCode: string): Promise<string> {
  const channel = await prisma.salesChannel.findUnique({ where: { code: channelCode } });
  if (!channel) throw new NotFoundError('Sales channel not found');

  const products = await prisma.product.findMany({
    where: { status: 'ACTIVE' },
    include: {
      category: true,
      variants: true,
      inventory: true,
      channelMappings: { where: { salesChannelId: channel.id } },
    },
    orderBy: { sku: 'asc' },
  });

  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'internal_sku',
    'external_listing_id',
    'channel_code',
    'title',
    'category',
    'selling_price',
    'mrp',
    'available_stock',
    'listing_status',
    'hsn_code',
    'weight_grams',
  ];

  const rows: string[] = [headers.join(',')];
  for (const p of products) {
    const map = p.channelMappings.find((m) => !m.variantId);
    const totalStock = p.inventory.reduce(
      (sum, i) => sum + Math.max(0, i.availableQty - i.safetyStock),
      0
    );
    const allocated = map?.allocatedStock !== null && map?.allocatedStock !== undefined
      ? Math.min(totalStock, map.allocatedStock)
      : totalStock;

    rows.push(
      [
        esc(p.sku),
        esc(map?.externalListingId || ''),
        esc(channel.code),
        esc(map?.channelTitle || p.name),
        esc(p.category.name),
        Number(map?.channelPrice ?? p.sellingPrice).toFixed(2),
        Number(p.mrp ?? p.sellingPrice).toFixed(2),
        allocated,
        esc(map?.listingStatus || 'UNMAPPED'),
        esc(p.hsnCode || '9615'),
        p.weightGrams,
      ].join(',')
    );
  }

  await prisma.channelSyncLog.create({
    data: {
      salesChannelId: channel.id,
      syncType: 'PRODUCT_CSV_EXPORT',
      direction: 'EXPORT',
      status: 'COMPLETED',
      itemsProcessed: products.length,
      itemsFailed: 0,
      finishedAt: new Date(),
    },
  });

  return rows.join('\n');
}

export async function importChannelOrders(channelCode: string, rows: ImportedOrderRow[], actorUserId?: string) {
  const channel = await prisma.salesChannel.findUnique({ where: { code: channelCode } });
  if (!channel) throw new NotFoundError('Sales channel not found');

  let imported = 0;
  let skippedDuplicates = 0;
  const errors: Array<{ externalOrderId: string; reason: string }> = [];

  for (const row of rows) {
    if (!row.externalOrderId || !row.sku || !row.quantity) {
      errors.push({ externalOrderId: row.externalOrderId || 'UNKNOWN', reason: 'Missing externalOrderId, sku, or quantity' });
      continue;
    }

    const existing = await prisma.channelOrder.findUnique({
      where: {
        salesChannelId_externalOrderId: {
          salesChannelId: channel.id,
          externalOrderId: row.externalOrderId,
        },
      },
    });

    if (existing) {
      skippedDuplicates++;
      continue;
    }

    try {
      await prisma.$transaction(async (tx) => {
        const variant = await tx.productVariant.findUnique({
          where: { sku: row.sku },
          include: { product: true },
        });
        const product = variant
          ? variant.product
          : await tx.product.findUnique({ where: { sku: row.sku } });

        if (!product) {
          throw new Error(`SKU ${row.sku} not found in central catalogue`);
        }

        const inv = await tx.inventory.findFirst({
          where: {
            productId: product.id,
            ...(variant ? { variantId: variant.id } : {}),
          },
        });

        if (inv) {
          if (inv.availableQty < row.quantity) {
            throw new Error(`Insufficient central stock for ${row.sku} (available: ${inv.availableQty})`);
          }
          await tx.inventory.update({
            where: { id: inv.id },
            data: { availableQty: { decrement: row.quantity } },
          });
        }

        const subtotal = row.unitPrice * row.quantity;
        const shippingCharge = row.shippingCharge ?? 0;
        const marketplaceFee = row.marketplaceFee ?? Math.round(subtotal * 0.12);
        const totalAmount = subtotal + shippingCharge;
        const unitCost = Number(variant?.costPrice ?? product.baseCostPrice);
        const orderNumber = `RR-${channel.code.toUpperCase().slice(0, 3)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

        const order = await tx.order.create({
          data: {
            orderNumber,
            externalOrderId: row.externalOrderId,
            salesChannelId: channel.id,
            customerName: row.customerName || `${channel.name} Customer`,
            customerEmail: row.customerEmail || `${channel.code}-order@marketplace.local`,
            customerPhone: row.customerPhone || '0000000000',
            shippingAddressJson: { source: channel.name, externalOrderId: row.externalOrderId },
            subtotal,
            shippingCharge,
            marketplaceFee,
            costOfGoods: unitCost * row.quantity,
            totalAmount,
            status: row.fulfilmentStatus || 'PROCESSING',
            paymentStatus: row.paymentStatus || 'PENDING',
            attributionSource: channel.code.toUpperCase(),
            placedAt: row.placedAt ? new Date(row.placedAt) : new Date(),
            items: {
              create: [
                {
                  productId: product.id,
                  variantId: variant?.id ?? null,
                  sku: row.sku,
                  title: product.name,
                  variantTitle: variant?.title ?? null,
                  quantity: row.quantity,
                  unitPrice: row.unitPrice,
                  unitCost,
                  lineTotal: subtotal,
                },
              ],
            },
          },
        });

        await tx.channelOrder.create({
          data: {
            salesChannelId: channel.id,
            orderId: order.id,
            externalOrderId: row.externalOrderId,
            rawOrderJson: row as unknown as Prisma.InputJsonValue,
          },
        });

        if (inv) {
          await tx.inventoryMovement.create({
            data: {
              inventoryId: inv.id,
              type: 'SALE',
              quantityDelta: -row.quantity,
              referenceType: `CHANNEL_${channel.code.toUpperCase()}`,
              referenceId: order.id,
              note: `Imported external order ${row.externalOrderId}`,
              createdById: actorUserId,
            },
          });
        }
      });
      imported++;
    } catch (err: any) {
      errors.push({ externalOrderId: row.externalOrderId, reason: err?.message || 'Import error' });
    }
  }

  await prisma.channelSyncLog.create({
    data: {
      salesChannelId: channel.id,
      syncType: 'ORDER_IMPORT',
      direction: 'IMPORT',
      status: errors.length > 0 ? 'COMPLETED_WITH_ERRORS' : 'COMPLETED',
      itemsProcessed: imported,
      itemsFailed: errors.length,
      errorSummary: errors.length > 0 ? `${errors.length} rows failed, ${skippedDuplicates} duplicates skipped` : null,
      detailsJson: { imported, skippedDuplicates, errors } as Prisma.InputJsonValue,
      finishedAt: new Date(),
    },
  });

  await prisma.salesChannel.update({
    where: { id: channel.id },
    data: { lastSyncedAt: new Date() },
  });

  return { imported, skippedDuplicates, errors };
}

export async function runChannelSyncCheck(channelCode: string) {
  const channel = await prisma.salesChannel.findUnique({ where: { code: channelCode } });
  if (!channel) throw new NotFoundError('Sales channel not found');

  const connector = getConnector(channelCode);
  const authResult = await connector.authenticate();

  const log = await prisma.channelSyncLog.create({
    data: {
      salesChannelId: channel.id,
      syncType: 'CONNECTION_CHECK',
      direction: 'BIDIRECTIONAL',
      status: authResult.authenticated ? 'SUCCESS' : authResult.mode,
      itemsProcessed: 0,
      itemsFailed: 0,
      errorSummary: authResult.authenticated ? null : authResult.message,
      detailsJson: authResult as unknown as Prisma.InputJsonValue,
      finishedAt: new Date(),
    },
  });

  return { channel, authResult, log };
}
