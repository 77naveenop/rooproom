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
  await ensureMediaTable();
  const rows = await prisma.$queryRaw<
    Array<{ id: string; mime_type: string; data: Uint8Array | Buffer }>
  >`
    SELECT "id", "mime_type", "data"
    FROM "uploaded_media"
    WHERE "id" = ${id}
    LIMIT 1
  `;

  if (!rows || rows.length === 0) return null;
  const row = rows[0];
  return {
    id: row.id,
    mimeType: row.mime_type,
    data: Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data),
  };
}
