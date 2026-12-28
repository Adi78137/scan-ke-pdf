import { normalizeRotation } from './state.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function sourceRect(crop, srcW, srcH) {
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const sx = clamp(Math.round(c.x * srcW), 0, srcW - 1);
  const sy = clamp(Math.round(c.y * srcH), 0, srcH - 1);
  const sw = clamp(Math.round(c.w * srcW), 1, srcW - sx);
  const sh = clamp(Math.round(c.h * srcH), 1, srcH - sy);
  return { sx, sy, sw, sh };
}

export function rotatedSize(w, h, rotation) {
  const r = normalizeRotation(rotation);
  return r === 90 || r === 270 ? { width: h, height: w } : { width: w, height: h };
}

export function fitScale(w, h, maxDim) {
  const longest = Math.max(w, h);
  if (!maxDim || longest <= maxDim) return 1;
  return maxDim / longest;
}

export async function decodeImage(file) {
  // from-image menghormati rotasi EXIF dari kamera HP.
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}

export async function renderPage(page, { bw = false, maxDim = null, quality = 0.9 } = {}) {
  const bitmap = await decodeImage(page.file);
  try {
    const { sx, sy, sw, sh } = sourceRect(page.crop, bitmap.width, bitmap.height);
    const rotation = normalizeRotation(page.rotation);
    const { width: rw, height: rh } = rotatedSize(sw, sh, rotation);
    const scale = fitScale(rw, rh, maxDim);

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(rw * scale));
    canvas.height = Math.max(1, Math.round(rh * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D tidak tersedia');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (bw) ctx.filter = 'grayscale(1) contrast(1.2)';

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(bitmap, sx, sy, sw, sh, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal mengubah gambar jadi JPEG'))), 'image/jpeg', quality);
    });
    return blob;
  } finally {
    bitmap.close();
  }
}
