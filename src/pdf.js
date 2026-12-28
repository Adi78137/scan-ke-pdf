import { PDFDocument } from 'pdf-lib';
import { renderPage } from './image.js';

// Tiap halaman PDF seukuran gambarnya (1 px = 1 pt) dan gambar menutupi seluruh halaman tanpa margin.
export async function buildPdf(jpegBlobs, { title = 'Scan' } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator('Scan ke PDF');
  doc.setProducer('Scan ke PDF');

  for (const blob of jpegBlobs) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const img = await doc.embedJpg(bytes);
    const page = doc.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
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
