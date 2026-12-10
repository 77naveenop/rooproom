import { apiFetch } from './api';

async function compressImageFile(file: File, maxDim = 1200, quality = 0.84): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return file;
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const outType = file.type === 'image/png' ? 'image/png' : 'image/webp';
      canvas.toBlob(
        (blob) => {
          if (!blob || (blob.size >= file.size && scale === 1)) {
            resolve(file);
            return;
          }
          const ext = outType === 'image/png' ? 'png' : 'webp';
          const base = file.name.replace(/\.[^/.]+$/, '') || 'product';
          resolve(new File([blob], `${base}.${ext}`, { type: outType }));
        },
        outType,
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export async function uploadAdminImage(file: File): Promise<{ url: string }> {
  const prepared = await compressImageFile(file);
  const body = new FormData();
  body.append('file', prepared);
  return apiFetch<{ url: string }>('/admin/media/upload', {
    method: 'POST',
    body,
    isFormData: true,
  });
}

export async function uploadAdminImages(files: FileList | File[]): Promise<string[]> {
  const list = Array.from(files).slice(0, 10);
  if (list.length === 0) return [];
  const prepared = await Promise.all(list.map((f) => compressImageFile(f)));
  const body = new FormData();
  for (const file of prepared) {
    body.append('files', file);
  }
  const res = await apiFetch<{ urls: string[] }>('/admin/media/upload-multiple', {
    method: 'POST',
    body,
    isFormData: true,
  });
  return res.urls || [];
}
