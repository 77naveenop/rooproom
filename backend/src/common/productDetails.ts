import { prisma } from '../config/prisma';

export interface ProductExtraDetails {
  brand: string | null;
  style: string | null;
  highlights: string[];
}

let detailsTableReady: Promise<void> | null = null;

export function ensureProductDetailsTable(): Promise<void> {
  if (!detailsTableReady) {
    detailsTableReady = prisma
      .$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS "product_details" (
          "product_id" TEXT PRIMARY KEY,
          "brand" TEXT,
          "style" TEXT,
          "highlights_json" TEXT NOT NULL DEFAULT '[]',
          "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      )
      .then(() => undefined)
      .catch((err) => {
        detailsTableReady = null;
        throw err;
      });
  }
  return detailsTableReady;
}

export function normalizeHighlights(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => String(item).replace(/^[•\-\*]\s*/, '').trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/\r?\n/)
      .map((line) => line.replace(/^[•\-\*]\s*/, '').trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  return [];
}

export async function saveProductExtraDetails(
  productId: string,
  input: { brand?: string | null; style?: string | null; highlights?: unknown }
) {
  await ensureProductDetailsTable();
  const brand = input.brand !== undefined ? (input.brand?.trim() || null) : undefined;
  const style = input.style !== undefined ? (input.style?.trim() || null) : undefined;
  const highlights = input.highlights !== undefined ? normalizeHighlights(input.highlights) : undefined;

  if (brand === undefined && style === undefined && highlights === undefined) {
    return;
  }

  const existing = await getProductExtraDetails(productId);
  const nextBrand = brand !== undefined ? brand : existing.brand;
  const nextStyle = style !== undefined ? style : existing.style;
  const nextHighlights = highlights !== undefined ? highlights : existing.highlights;
  const highlightsJson = JSON.stringify(nextHighlights);

  await prisma.$executeRaw`
    INSERT INTO "product_details" ("product_id", "brand", "style", "highlights_json", "updated_at")
    VALUES (${productId}, ${nextBrand}, ${nextStyle}, ${highlightsJson}, NOW())
    ON CONFLICT ("product_id")
    DO UPDATE SET
      "brand" = EXCLUDED."brand",
      "style" = EXCLUDED."style",
      "highlights_json" = EXCLUDED."highlights_json",
      "updated_at" = NOW()
  `;
}

export async function getProductExtraDetails(productId: string): Promise<ProductExtraDetails> {
  let rows: Array<{ brand: string | null; style: string | null; highlights_json: string }> = [];
  try {
    rows = await prisma.$queryRaw<
      Array<{ brand: string | null; style: string | null; highlights_json: string }>
    >`
      SELECT "brand", "style", "highlights_json"
      FROM "product_details"
      WHERE "product_id" = ${productId}
      LIMIT 1
    `;
  } catch (err: any) {
    if (err?.code === 'P2010' || String(err?.message || '').includes('42P01') || String(err?.message || '').includes('does not exist')) {
      await ensureProductDetailsTable();
      return { brand: null, style: null, highlights: [] };
    }
    throw err;
  }

  if (!rows || rows.length === 0) {
    return { brand: null, style: null, highlights: [] };
  }

  const row = rows[0];
  let highlights: string[] = [];
  try {
    const parsed = JSON.parse(row.highlights_json);
    if (Array.isArray(parsed)) highlights = parsed.map(String).filter(Boolean);
  } catch {
    highlights = [];
  }
  return { brand: row.brand, style: row.style, highlights };
}

export async function getProductExtraDetailsMap(
  productIds: string[]
): Promise<Map<string, ProductExtraDetails>> {
  const map = new Map<string, ProductExtraDetails>();
  if (productIds.length === 0) return map;

  let rows: Array<{ product_id: string; brand: string | null; style: string | null; highlights_json: string }> = [];
  try {
    rows = await prisma.$queryRaw<
      Array<{ product_id: string; brand: string | null; style: string | null; highlights_json: string }>
    >`
      SELECT "product_id", "brand", "style", "highlights_json"
      FROM "product_details"
    `;
  } catch (err: any) {
    if (err?.code === 'P2010' || String(err?.message || '').includes('42P01') || String(err?.message || '').includes('does not exist')) {
      await ensureProductDetailsTable();
      return map;
    }
    throw err;
  }

  const idSet = new Set(productIds);
  for (const row of rows || []) {
    if (!idSet.has(row.product_id)) continue;
    let highlights: string[] = [];
    try {
      const parsed = JSON.parse(row.highlights_json);
      if (Array.isArray(parsed)) highlights = parsed.map(String).filter(Boolean);
    } catch {
      highlights = [];
    }
    map.set(row.product_id, { brand: row.brand, style: row.style, highlights });
  }
  return map;
}

export async function deleteProductExtraDetails(productId: string) {
  await ensureProductDetailsTable();
  await prisma.$executeRaw`DELETE FROM "product_details" WHERE "product_id" = ${productId}`;
}
