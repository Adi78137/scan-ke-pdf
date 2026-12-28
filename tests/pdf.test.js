import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { A4, pageSizeFor, fitInside, buildPdf } from '../src/pdf.js';

// JPEG putih 1x1 piksel untuk uji pembuatan PDF di Node.
const TINY_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

const tinyJpegBlob = () => new Blob([Buffer.from(TINY_JPEG_BASE64, 'base64')], { type: 'image/jpeg' });

describe('pageSizeFor', () => {
  it('uses A4 portrait for tall or square images and landscape for wide images', () => {
    expect(pageSizeFor(1200, 1600)).toEqual({ width: A4.width, height: A4.height });
    expect(pageSizeFor(1000, 1000)).toEqual({ width: A4.width, height: A4.height });
    expect(pageSizeFor(1600, 1200)).toEqual({ width: A4.height, height: A4.width });
  });
});

describe('fitInside', () => {
  it('keeps aspect ratio, fits the limiting side and centers the image', () => {
    const box = fitInside(600, 800, 538.58, 785.19);
    expect(box.width).toBeCloseTo(538.58, 2);
    expect(box.height).toBeCloseTo(718.11, 2);
    expect(box.x).toBeCloseTo(0, 2);
    expect(box.y).toBeCloseTo((785.19 - box.height) / 2, 2);
  });

  it('limits wide panoramic images by width', () => {
    const box = fitInside(4000, 400, 1000, 1000);
    expect(box.width).toBeCloseTo(1000, 5);
    expect(box.height).toBeCloseTo(100, 5);
    expect(box.x).toBeCloseTo(0, 5);
    expect(box.y).toBeCloseTo(450, 5);
  });
});

describe('buildPdf', () => {
  it('creates one A4 page per image with the title set', async () => {
    const bytes = await buildPdf([tinyJpegBlob(), tinyJpegBlob(), tinyJpegBlob()], { title: 'Arsip surat' });
    expect(bytes).toBeInstanceOf(Uint8Array);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getTitle()).toBe('Arsip surat');
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(A4.width, 1);
    expect(height).toBeCloseTo(A4.height, 1);
  });

  it('rejects input that is not a JPEG', async () => {
    await expect(buildPdf([new Blob(['bukan gambar'], { type: 'image/jpeg' })])).rejects.toThrow();
  });
});
