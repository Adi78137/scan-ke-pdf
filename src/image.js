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

// Pindai segmen JPEG: kembalikan orientasi EXIF dan salinan tanpa metadata APP1/APP13
// (GPS, kamera, thumbnail) supaya foto utuh bisa disalin ke PDF tanpa kompresi ulang.
export function cleanJpeg(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const kept = [bytes.subarray(0, 2)];
  let orientation = 1;
  let o = 2;
  while (o + 2 <= bytes.length) {
    if (bytes[o] !== 0xff) return null;
    while (o + 1 < bytes.length && bytes[o + 1] === 0xff) o += 1;
    if (o + 2 > bytes.length) return null;
    const marker = bytes[o + 1];
    if (marker === 0xda) {
      kept.push(bytes.subarray(o));
      const total = kept.reduce((n, part) => n + part.length, 0);
      const out = new Uint8Array(total);
      let at = 0;
      for (const part of kept) {
        out.set(part, at);
        at += part.length;
      }
      return { orientation, bytes: out };
    }
    if (marker === 0xd9) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      kept.push(bytes.subarray(o, o + 2));
      o += 2;
      continue;
    }
    if (o + 4 > bytes.length) return null;
    const length = (bytes[o + 2] << 8) | bytes[o + 3];
    const end = o + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    if (marker === 0xe1) {
      orientation = exifOrientation(bytes.subarray(o + 4, end)) ?? orientation;
    }
    if (marker !== 0xe1 && marker !== 0xed) kept.push(bytes.subarray(o, end));
    o = end;
  }
  return null;
}

function exifOrientation(seg) {
  if (seg.length < 16) return null;
  const tag = (i) => (seg[i] << 8) | seg[i + 1];
  if (tag(0) !== 0x4578 || tag(2) !== 0x6966 || seg[4] !== 0 || seg[5] !== 0) return null;
  const tiff = 6;
  const order = tag(tiff);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const get16 = (i) => (order === 0x4949 ? seg[i] | (seg[i + 1] << 8) : tag(i));
  const get32 = (i) =>
    order === 0x4949
      ? (seg[i] | (seg[i + 1] << 8) | (seg[i + 2] << 16) | (seg[i + 3] << 24)) >>> 0
      : ((seg[i] << 24) | (seg[i + 1] << 16) | (seg[i + 2] << 8) | seg[i + 3]) >>> 0;
  const ifd = tiff + get32(tiff + 4);
  if (ifd + 2 > seg.length) return null;
  const count = get16(ifd);
  for (let i = 0; i < count; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > seg.length) return null;
    if (get16(entry) === 0x0112) {
      const value = get16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

// Kadar ringan supaya teks surat lebih tegas tanpa halo atau mengubah warna cap/tanda tangan.
export const ENHANCE_CONTRAST = 1.06;
export const SHARPEN_AMOUNT = 0.14;

// Unsharp mask 5 titik (pusat + 4 tetangga) pada RGBA; piksel tepi dibiarkan agar tidak ada artefak bingkai.
export function sharpenPixels(data, width, height, amount = SHARPEN_AMOUNT) {
  if (!amount || width < 3 || height < 3) return data;
  const src = new Uint8ClampedArray(data);
  const center = 1 + 4 * amount;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        const sum = src[i - 4 + c] + src[i + 4 + c] + src[i - width * 4 + c] + src[i + width * 4 + c];
        data[i + c] = src[i + c] * center - amount * sum;
      }
    }
  }
  return data;
}

export async function renderPage(page, { bw = false, enhance = false, maxDim = null, quality = 0.9 } = {}) {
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
    else if (enhance) ctx.filter = `contrast(${ENHANCE_CONTRAST})`;

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(bitmap, sx, sy, sw, sh, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale);

    if (enhance) {
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      sharpenPixels(image.data, canvas.width, canvas.height, SHARPEN_AMOUNT);
      ctx.putImageData(image, 0, 0);
    }

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal mengubah gambar jadi JPEG'))), 'image/jpeg', quality);
    });
    return blob;
  } finally {
    bitmap.close();
  }
}
