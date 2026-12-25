import crypto from 'node:crypto';
import multer from 'multer';
import { prisma } from '../config/prisma';
import { AppError } from './errors';

const allowedImageMimeTypes = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

export const productImageUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024, // 4 MB max raw payload (client pre-compresses photos to ~50-150 KB)
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!allowedImageMimeTypes.has(file.mimetype.toLowerCase())) {
      return cb(
        new AppError(
          'Unsupported image format. Please upload JPEG, PNG, WEBP, or GIF.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    cb(null, true);
  },
});

export const productMultiImageUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024,
    files: 10,
  },
  fileFilter: (_req, file, cb) => {
    if (!allowedImageMimeTypes.has(file.mimetype.toLowerCase())) {
      return cb(
        new AppError(
          'Unsupported image format. Please upload JPEG, PNG, WEBP, or GIF.',
          400,
          'INVALID_FILE_TYPE'
        )
      );
    }
    cb(null, true);
  },
});

let mediaTableReady: Promise<void> | null = null;

export function ensureMediaTable(): Promise<void> {
  if (!mediaTableReady) {
    mediaTableReady = prisma
      .$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS "uploaded_media" (
          "id" TEXT PRIMARY KEY,
          "filename" TEXT NOT NULL,
          "mime_type" TEXT NOT NULL,
          "size_bytes" INTEGER NOT NULL,
          "data" BYTEA NOT NULL,
          "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      )
      .then(() => undefined)
      .catch((err) => {
        mediaTableReady = null;
        throw err;
      });
  }
  return mediaTableReady;
}

const mediaMemoryCache = new Map<string, { id: string; mimeType: string; data: Buffer }>();
const MAX_MEDIA_CACHE_ENTRIES = 60;
const MAX_MEDIA_CACHE_BYTES = 12 * 1024 * 1024;
let currentMediaCacheBytes = 0;

function cacheMediaEntry(entry: { id: string; mimeType: string; data: Buffer }) {
  if (entry.data.byteLength > 1024 * 1024) return;
  const existing = mediaMemoryCache.get(entry.id);
  if (existing) {
    mediaMemoryCache.delete(entry.id);
    currentMediaCacheBytes -= existing.data.byteLength;
  }
  while (
    mediaMemoryCache.size >= MAX_MEDIA_CACHE_ENTRIES ||
    currentMediaCacheBytes + entry.data.byteLength > MAX_MEDIA_CACHE_BYTES
  ) {
    const oldestKey = mediaMemoryCache.keys().next().value;
    if (!oldestKey) break;
    const evicted = mediaMemoryCache.get(oldestKey);
    mediaMemoryCache.delete(oldestKey);
    if (evicted) currentMediaCacheBytes -= evicted.data.byteLength;
  }
  mediaMemoryCache.set(entry.id, entry);
  currentMediaCacheBytes += entry.data.byteLength;
}

export async function saveUploadedMedia(params: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}) {
  await ensureMediaTable();
  const id = `med_${crypto.randomBytes(12).toString('hex')}`;
  const cleanName = params.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'image';
  const sizeBytes = params.buffer.byteLength;

  await prisma.$executeRaw`
    INSERT INTO "uploaded_media" ("id", "filename", "mime_type", "size_bytes", "data")
    VALUES (${id}, ${cleanName}, ${params.mimeType}, ${sizeBytes}, ${params.buffer})
  `;

  cacheMediaEntry({ id, mimeType: params.mimeType, data: params.buffer });

  return {
    id,
    url: `/api/v1/catalogue/media/${id}`,
    mimeType: params.mimeType,
    sizeBytes,
  };
}

export async function getUploadedMediaById(id: string): Promise<{
  id: string;
  mimeType: string;
  data: Buffer;
} | null> {
  const mem = mediaMemoryCache.get(id);
  if (mem) return mem;

  let rows: Array<{ id: string; mime_type: string; data: Uint8Array | Buffer }> = [];
  try {
    rows = await prisma.$queryRaw<
      Array<{ id: string; mime_type: string; data: Uint8Array | Buffer }>
    >`
      SELECT "id", "mime_type", "data"
      FROM "uploaded_media"
      WHERE "id" = ${id}
      LIMIT 1
    `;
  } catch (err: any) {
    // Only run DDL if table doesn't exist yet on a fresh DB
    if (err?.code === 'P2010' || String(err?.message || '').includes('42P01') || String(err?.message || '').includes('does not exist')) {
      await ensureMediaTable();
      return null;
    }
    throw err;
  }

  if (!rows || rows.length === 0) return null;
  const row = rows[0];
  const result = {
    id: row.id,
    mimeType: row.mime_type,
    data: Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data),
  };
  cacheMediaEntry(result);
  return result;
}
