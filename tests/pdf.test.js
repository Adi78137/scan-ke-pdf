import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildPdf } from '../src/pdf.js';

// JPEG putih 1x1 piksel untuk uji pembuatan PDF di Node.
const TINY_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

const tinyJpegBlob = () => new Blob([Buffer.from(TINY_JPEG_BASE64, 'base64')], { type: 'image/jpeg' });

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

  it('rejects input that is not a JPEG', async () => {
    await expect(buildPdf([new Blob(['bukan gambar'], { type: 'image/jpeg' })])).rejects.toThrow();
  });
});
