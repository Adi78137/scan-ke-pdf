import { PDFDocument } from 'pdf-lib';
import { renderPage } from './image.js';

export const A4 = { width: 595.28, height: 841.89 };
export const MARGIN = 28.35; // 10 mm dalam point

export function pageSizeFor(imgW, imgH) {
  return imgW > imgH ? { width: A4.height, height: A4.width } : { width: A4.width, height: A4.height };
}

export function fitInside(imgW, imgH, maxW, maxH) {
  const scale = Math.min(maxW / imgW, maxH / imgH);
  const width = imgW * scale;
  const height = imgH * scale;
  return { x: (maxW - width) / 2, y: (maxH - height) / 2, width, height };
}

export async function buildPdf(jpegBlobs, { title = 'Scan' } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator('Scan ke PDF');
  doc.setProducer('Scan ke PDF');

  for (const blob of jpegBlobs) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const img = await doc.embedJpg(bytes);
    const { width: pw, height: ph } = pageSizeFor(img.width, img.height);
    const page = doc.addPage([pw, ph]);
    const box = fitInside(img.width, img.height, pw - 2 * MARGIN, ph - 2 * MARGIN);
    page.drawImage(img, { x: MARGIN + box.x, y: MARGIN + box.y, width: box.width, height: box.height });
  }
  return doc.save();
}

export async function exportPdf(pages, { bw = false, onProgress } = {}) {
  const blobs = [];
  for (let i = 0; i < pages.length; i += 1) {
    onProgress?.(i + 1, pages.length);
    blobs.push(await renderPage(pages[i], { bw, maxDim: 3000, quality: 0.9 }));
  }
  return buildPdf(blobs);
}
