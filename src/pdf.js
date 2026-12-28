import { PDFDocument, clip, degrees, endPath, popGraphicsState, pushGraphicsState, rectangle } from 'pdf-lib';
import { cleanJpeg, renderPage, rotatedSize, sourceRect } from './image.js';
import { normalizeRotation } from './state.js';

const mm = (v) => (v * 72) / 25.4;

// Margin 12 mm di tiap sisi, dalam point.
export const MARGIN_PT = mm(12);
export const A4_PORTRAIT = [mm(210), mm(297)];

// Orientasi EXIF yang hanya berupa rotasi (tanpa cermin), dalam derajat searah jarum jam.
const EXIF_CW = { 1: 0, 3: 180, 6: 90, 8: 270 };

// Posisi gambar di halaman: ikuti foto (1 px = 1 pt) atau muat ke dalam A4 (orientasi ikut foto).
export function placeImage(imgW, imgH, { margin = 0, pageSize = 'photo' } = {}) {
  const pad = Math.max(0, Number(margin) || 0);
  if (pageSize !== 'a4') {
    return { pageW: imgW + pad * 2, pageH: imgH + pad * 2, x: pad, y: pad, w: imgW, h: imgH };
  }
  const [short, long] = A4_PORTRAIT;
  const [pageW, pageH] = imgW > imgH ? [long, short] : [short, long];
  const boxW = Math.max(1, pageW - pad * 2);
  const boxH = Math.max(1, pageH - pad * 2);
  const scale = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return { pageW, pageH, x: (pageW - w) / 2, y: (pageH - h) / 2, w, h };
}

// Letak gambar JPEG mentah di halaman agar orientasi EXIF, potongan, dan putaran pengguna
// tampil sama seperti hasil render kanvas, tanpa mengompres ulang pikselnya.
export function placeJpegLayout(
  rawW,
  rawH,
  { orientation = 1, rotation = 0, crop = null, margin = 0, pageSize = 'photo' } = {},
) {
  const e = EXIF_CW[orientation];
  if (e === undefined) return null;
  const r = normalizeRotation(rotation);
  const swapped = e === 90 || e === 270;
  const oW = swapped ? rawH : rawW;
  const oH = swapped ? rawW : rawH;
  // Koordinat potongan mengikuti gambar setelah orientasi EXIF, sebelum diputar pengguna.
  const { sx, sy, sw, sh } = sourceRect(crop, oW, oH);
  const { width: fw, height: fh } = rotatedSize(sw, sh, r);
  const box = placeImage(fw, fh, { margin, pageSize });
  const s = box.w / fw;

  const toPage = (ox, oy) => {
    const p = ox - sx;
    const q = oy - sy;
    let fx;
    let fy;
    if (r === 90) [fx, fy] = [sh - q, p];
    else if (r === 180) [fx, fy] = [sw - p, sh - q];
    else if (r === 270) [fx, fy] = [q, sw - p];
    else [fx, fy] = [p, q];
    return { x: box.x + fx * s, y: box.y + box.h - fy * s };
  };

  const topLeft = e === 90 ? [rawH, 0] : e === 180 ? [rawW, rawH] : e === 270 ? [0, rawW] : [0, 0];
  const corner = toPage(topLeft[0], topLeft[1]);
  const rotate = (360 - ((e + r) % 360)) % 360;
  const localH = rawH * s;
  const dx = rotate === 90 ? localH : rotate === 270 ? -localH : 0;
  const dy = rotate === 0 ? -localH : rotate === 180 ? localH : 0;
  return {
    pageW: box.pageW,
    pageH: box.pageH,
    x: corner.x + dx,
    y: corner.y + dy,
    width: rawW * s,
    height: rawH * s,
    rotate,
    // Batas gambar yang terlihat; bagian di luar potongan tidak boleh melimpah ke margin.
    clip: { x: box.x, y: box.y, w: box.w, h: box.h },
  };
}

// items: Blob JPEG atau descriptor { jpeg, orientation, crop, rotation } dari exportPdf.
export async function buildPdf(items, { title = 'Scan', margin = 0, pageSize = 'photo' } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator('Scan ke PDF');
  doc.setProducer('Scan ke PDF');

  for (const item of items) {
    if (item instanceof Blob) {
      const bytes = new Uint8Array(await item.arrayBuffer());
      const img = await doc.embedJpg(bytes);
      const box = placeImage(img.width, img.height, { margin, pageSize });
      const page = doc.addPage([box.pageW, box.pageH]);
      page.drawImage(img, { x: box.x, y: box.y, width: box.w, height: box.h });
      continue;
    }
    const img = await doc.embedJpg(item.jpeg);
    const plan = placeJpegLayout(img.width, img.height, { ...item, margin, pageSize });
    if (!plan) throw new Error('Orientasi JPEG tidak didukung');
    const page = doc.addPage([plan.pageW, plan.pageH]);
    const { x, y, w, h } = plan.clip;
    page.pushOperators(pushGraphicsState(), rectangle(x, y, w, h), clip(), endPath());
    page.drawImage(img, {
      x: plan.x,
      y: plan.y,
      width: plan.width,
      height: plan.height,
      rotate: degrees(plan.rotate),
    });
    page.pushOperators(popGraphicsState());
  }
  return doc.save();
}

// JPEG berwarna (termasuk yang dipotong/diputar) disalin apa adanya ke PDF; yang perlu
// diubah pikselnya (hitam-putih, pertajam, PNG/WebP, EXIF cermin) dirender ulang.
async function originalJpeg(page, bw, enhance) {
  if (bw || enhance) return null;
  const bytes = new Uint8Array(await page.file.arrayBuffer());
  const clean = cleanJpeg(bytes);
  if (!clean || EXIF_CW[clean.orientation] === undefined) return null;
  return { jpeg: clean.bytes, orientation: clean.orientation, crop: page.crop, rotation: page.rotation };
}

export async function exportPdf(pages, { bw = false, enhance = false, margin = 0, pageSize = 'photo', onProgress } = {}) {
  const items = [];
  for (let i = 0; i < pages.length; i += 1) {
    onProgress?.(i + 1, pages.length);
    const original = await originalJpeg(pages[i], bw, enhance);
    items.push(
      original ?? (await renderPage(pages[i], { bw, enhance, maxDim: 4096, quality: enhance ? 0.96 : 0.95 })),
    );
  }
  return buildPdf(items, { margin, pageSize });
}
