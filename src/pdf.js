import { PDFDocument } from 'pdf-lib';
import { renderPage } from './image.js';

const mm = (v) => (v * 72) / 25.4;

// Margin 12 mm di tiap sisi, dalam point.
export const MARGIN_PT = mm(12);
export const A4_PORTRAIT = [mm(210), mm(297)];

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

export async function buildPdf(jpegBlobs, { title = 'Scan', margin = 0, pageSize = 'photo' } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator('Scan ke PDF');
  doc.setProducer('Scan ke PDF');

  for (const blob of jpegBlobs) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const img = await doc.embedJpg(bytes);
    const box = placeImage(img.width, img.height, { margin, pageSize });
    const page = doc.addPage([box.pageW, box.pageH]);
    page.drawImage(img, { x: box.x, y: box.y, width: box.w, height: box.h });
  }
  return doc.save();
}

export async function exportPdf(pages, { bw = false, margin = 0, pageSize = 'photo', onProgress } = {}) {
  const blobs = [];
  for (let i = 0; i < pages.length; i += 1) {
    onProgress?.(i + 1, pages.length);
    blobs.push(await renderPage(pages[i], { bw, maxDim: 3000, quality: 0.9 }));
  }
  return buildPdf(blobs, { margin, pageSize });
}
