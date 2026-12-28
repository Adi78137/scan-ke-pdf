import { PDFDocument } from 'pdf-lib';
import { renderPage } from './image.js';

// Margin tipis 4 mm dalam point.
export const THIN_MARGIN = 11.34;

// Tanpa margin, halaman seukuran gambar (1 px = 1 pt). Dengan margin, halaman melebar sebesar margin di tiap sisi.
export async function buildPdf(jpegBlobs, { title = 'Scan', margin = 0 } = {}) {
  const pad = Math.max(0, Number(margin) || 0);
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator('Scan ke PDF');
  doc.setProducer('Scan ke PDF');

  for (const blob of jpegBlobs) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const img = await doc.embedJpg(bytes);
    const page = doc.addPage([img.width + pad * 2, img.height + pad * 2]);
    page.drawImage(img, { x: pad, y: pad, width: img.width, height: img.height });
  }
  return doc.save();
}

export async function exportPdf(pages, { bw = false, margin = 0, onProgress } = {}) {
  const blobs = [];
  for (let i = 0; i < pages.length; i += 1) {
    onProgress?.(i + 1, pages.length);
    blobs.push(await renderPage(pages[i], { bw, maxDim: 3000, quality: 0.9 }));
  }
  return buildPdf(blobs, { margin });
}
