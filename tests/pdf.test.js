import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { A4_PORTRAIT, buildPdf, MARGIN_PT, placeImage, placeJpegLayout } from '../src/pdf.js';

// JPEG putih 1x1 piksel untuk uji pembuatan PDF di Node.
const TINY_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

const tinyJpegBlob = () => new Blob([Buffer.from(TINY_JPEG_BASE64, 'base64')], { type: 'image/jpeg' });

const [A4_W, A4_H] = A4_PORTRAIT;

describe('placeImage', () => {
  it('sizes the page to the photo with 1 px = 1 pt when there is no margin', () => {
    expect(placeImage(900, 1200)).toEqual({ pageW: 900, pageH: 1200, x: 0, y: 0, w: 900, h: 1200 });
  });

  it('adds the 12 mm margin on every side around a photo-sized page', () => {
    const box = placeImage(900, 1200, { margin: MARGIN_PT });
    expect(box.pageW).toBeCloseTo(900 + MARGIN_PT * 2, 5);
    expect(box.pageH).toBeCloseTo(1200 + MARGIN_PT * 2, 5);
    expect(box).toMatchObject({ x: MARGIN_PT, y: MARGIN_PT, w: 900, h: 1200 });
  });

  it('fits a landscape photo centered on landscape A4 with margin', () => {
    const box = placeImage(1400, 900, { margin: MARGIN_PT, pageSize: 'a4' });
    expect(box.pageW).toBeCloseTo(A4_H, 5);
    expect(box.pageH).toBeCloseTo(A4_W, 5);
    expect(box.w).toBeCloseTo(A4_H - MARGIN_PT * 2, 5);
    expect(box.h / box.w).toBeCloseTo(900 / 1400, 6);
    expect(box.x).toBeCloseTo(MARGIN_PT, 5);
    expect(box.y).toBeCloseTo((A4_W - box.h) / 2, 5);
    expect(box.y).toBeGreaterThan(MARGIN_PT);
  });

  it('fits a portrait photo centered on portrait A4 and keeps the aspect ratio', () => {
    const box = placeImage(900, 1200, { margin: MARGIN_PT, pageSize: 'a4' });
    expect(box.pageW).toBeCloseTo(A4_W, 5);
    expect(box.pageH).toBeCloseTo(A4_H, 5);
    expect(box.w).toBeCloseTo(A4_W - MARGIN_PT * 2, 5);
    expect(box.h).toBeCloseTo((1200 / 900) * box.w, 5);
    expect(box.x).toBeCloseTo(MARGIN_PT, 5);
    expect(box.y).toBeCloseTo((A4_H - box.h) / 2, 5);
    expect(box.y).toBeGreaterThan(MARGIN_PT);
  });

  it('fills the width of A4 with no margin when the photo is wider than tall', () => {
    const box = placeImage(2000, 1000, { pageSize: 'a4' });
    expect(box.pageW).toBeCloseTo(A4_H, 5);
    expect(box.pageH).toBeCloseTo(A4_W, 5);
    expect(box.w).toBeCloseTo(A4_H, 5);
    expect(box.x).toBeCloseTo(0, 5);
    expect(box.y).toBeCloseTo((A4_W - box.h) / 2, 5);
  });
});

describe('placeJpegLayout', () => {
  it('matches placeImage for a normal unrotated, uncropped JPEG', () => {
    for (const opts of [{}, { margin: MARGIN_PT }, { pageSize: 'a4' }, { pageSize: 'a4', margin: MARGIN_PT }]) {
      const box = placeImage(900, 1200, opts);
      const plan = placeJpegLayout(900, 1200, { orientation: 1, ...opts });
      expect(plan.pageW).toBeCloseTo(box.pageW, 9);
      expect(plan.pageH).toBeCloseTo(box.pageH, 9);
      expect(plan.x).toBeCloseTo(box.x, 9);
      expect(plan.y).toBeCloseTo(box.y, 9);
      expect(plan.width).toBeCloseTo(box.w, 9);
      expect(plan.height).toBeCloseTo(box.h, 9);
      expect(plan.rotate).toBe(0);
    }
  });

  it('turns EXIF orientation 6 into a 270 degree clockwise PDF rotation on a portrait page', () => {
    // Foto 400x300 dengan EXIF 6 tampil tegak sebagai 300x400.
    expect(placeJpegLayout(400, 300, { orientation: 6 })).toEqual({
      pageW: 300,
      pageH: 400,
      x: 0,
      y: 400,
      width: 400,
      height: 300,
      rotate: 270,
      clip: { x: 0, y: 0, w: 300, h: 400 },
    });
  });

  it('combines EXIF orientation, a user rotation, and a crop', () => {
    // EXIF 6 (300x400 tegak) dipotong setengah atas lalu diputar 90 derajat searah jarum jam.
    const plan = placeJpegLayout(400, 300, { orientation: 6, rotation: 90, crop: { x: 0, y: 0, w: 1, h: 0.5 } });
    expect(plan.pageW).toBe(200);
    expect(plan.pageH).toBe(300);
    expect(plan.rotate).toBe(180);
    expect(plan.width).toBeCloseTo(400, 6);
    expect(plan.height).toBeCloseTo(300, 6);
    expect(plan.x).toBeCloseTo(200, 6);
    expect(plan.y).toBeCloseTo(300, 6);
  });

  it('returns null for mirrored EXIF orientations', () => {
    expect(placeJpegLayout(10, 10, { orientation: 2 })).toBeNull();
    expect(placeJpegLayout(10, 10, { orientation: 5 })).toBeNull();
  });
});

describe('buildPdf', () => {
  it('creates one page per image with the title set', async () => {
    const bytes = await buildPdf([tinyJpegBlob(), tinyJpegBlob(), tinyJpegBlob()], { title: 'Arsip surat' });
    expect(bytes).toBeInstanceOf(Uint8Array);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getTitle()).toBe('Arsip surat');
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBe(1);
    expect(height).toBe(1);
  });

  it('adds the margin on every side when asked', async () => {
    const bytes = await buildPdf([tinyJpegBlob()], { margin: MARGIN_PT });
    const doc = await PDFDocument.load(bytes);
    const { width, height } = doc.getPage(0).getSize();
    expect(MARGIN_PT).toBeCloseTo(34.02, 2);
    expect(width).toBeCloseTo(1 + MARGIN_PT * 2, 2);
    expect(height).toBeCloseTo(1 + MARGIN_PT * 2, 2);
  });

  it('puts the photo on an A4 page when pageSize is a4', async () => {
    const bytes = await buildPdf([tinyJpegBlob()], { margin: MARGIN_PT, pageSize: 'a4' });
    const doc = await PDFDocument.load(bytes);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(A4_W, 2);
    expect(height).toBeCloseTo(A4_H, 2);
  });

  it('embeds a lossless descriptor without recompressing the JPEG bytes', async () => {
    const jpeg = Buffer.from(TINY_JPEG_BASE64, 'base64');
    const bytes = await buildPdf([{ jpeg: new Uint8Array(jpeg), orientation: 1, crop: null, rotation: 0 }]);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(Buffer.from(bytes).includes(jpeg)).toBe(true);
  });

  it('rejects input that is not a JPEG', async () => {
    await expect(buildPdf([new Blob(['bukan gambar'], { type: 'image/jpeg' })])).rejects.toThrow();
  });
});
