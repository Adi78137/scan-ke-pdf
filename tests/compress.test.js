import { describe, it, expect } from 'vitest';
import {
  compressFilename,
  defaultCompressBase,
  fitImageSize,
  formatSize,
  stripJpegExif,
  targetCap,
  unfilterPng,
} from '../src/compress.js';

describe('targetCap', () => {
  it('scales the preset DPI by the longest page side in inches', () => {
    expect(targetCap(120, 11.6929)).toBe(1403);
    expect(targetCap(150, 11.6929)).toBe(1754);
    expect(targetCap(200, 11.6929)).toBe(2339);
  });

  it('never goes below 64 px or above 4096 px', () => {
    expect(targetCap(150, 0.1)).toBe(64);
    expect(targetCap(150, 0)).toBe(64);
    expect(targetCap(150, 40)).toBe(4096);
  });
});

describe('fitImageSize', () => {
  it('shrinks only when the longest side exceeds the cap', () => {
    expect(fitImageSize(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitImageSize(1000, 4000, 2000)).toEqual({ width: 500, height: 2000 });
    expect(fitImageSize(800, 1300, 1754)).toEqual({ width: 800, height: 1300 });
    expect(fitImageSize(640, 640, 640)).toEqual({ width: 640, height: 640 });
  });

  it('keeps at least one pixel on the short side', () => {
    expect(fitImageSize(10000, 3, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe('nama file kompres', () => {
  it('adds -kompres to the source name and strips .pdf', () => {
    expect(defaultCompressBase('Laporan Akhir.pdf')).toBe('Laporan Akhir-kompres');
    expect(defaultCompressBase('laporan.PDF')).toBe('laporan-kompres');
    expect(compressFilename('laporan-kompres', 'Laporan.pdf')).toBe('laporan-kompres.pdf');
    expect(compressFilename('laporan.pdf', 'Laporan.pdf')).toBe('laporan.pdf');
  });

  it('cleans invalid characters and falls back when the name is empty', () => {
    expect(defaultCompressBase('a/b:c?.pdf')).toBe('a-b-c-kompres');
    expect(defaultCompressBase('.pdf')).toBe('dokumen-kompres');
    expect(compressFilename('   ', 'Laporan.pdf')).toBe('Laporan-kompres.pdf');
    expect(compressFilename('...', 'x.pdf')).toBe('x-kompres.pdf');
    expect(compressFilename('a/b', 'x.pdf')).toBe('a-b.pdf');
    expect(defaultCompressBase(`${'a'.repeat(100)}.pdf`)).toBe(`${'a'.repeat(80)}-kompres`);
  });
});

describe('formatSize', () => {
  it('formats KB and MB like the scan tool', () => {
    expect(formatSize(500)).toBe('1 KB');
    expect(formatSize(135905)).toBe('133 KB');
    expect(formatSize(2.5 * 1024 * 1024)).toBe('2.5 MB');
    expect(formatSize(1024 * 1024)).toBe('1.0 MB');
  });
});

describe('stripJpegExif', () => {
  const app0 = [0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46]; // JFIF
  const app1 = [0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // Exif
  const dqt = [0xff, 0xdb, 0x00, 0x04, 0xaa, 0xbb];
  const sos = [0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0x33];
  const join = (...parts) => new Uint8Array(parts.flat());

  it('removes APP1 (EXIF) segments and keeps everything else byte for byte', () => {
    const jpeg = join([0xff, 0xd8], app0, app1, dqt, sos);
    const expected = join([0xff, 0xd8], app0, dqt, sos);
    expect(Array.from(stripJpegExif(jpeg))).toEqual(Array.from(expected));

    const twoExif = join([0xff, 0xd8], app1, app0, app1, sos);
    expect(Array.from(stripJpegExif(twoExif))).toEqual(Array.from(join([0xff, 0xd8], app0, sos)));
  });

  it('returns the original data when there is nothing to strip', () => {
    const jpeg = join([0xff, 0xd8], app0, dqt, sos);
    expect(stripJpegExif(jpeg)).toBe(jpeg);
  });

  it('returns the original data for truncated or non-JPEG input', () => {
    expect(Array.from(stripJpegExif(new Uint8Array([1, 2, 3])))).toEqual([1, 2, 3]);
    const truncated = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x20, 0x45]);
    expect(stripJpegExif(truncated)).toBe(truncated);
    const badLength = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x01, 0xff, 0xda]);
    expect(stripJpegExif(badLength)).toBe(badLength);
  });
});

describe('unfilterPng', () => {
  it('passes predictor 1 (none) through and rejects short data', () => {
    const raw = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(Array.from(unfilterPng(raw, 2, 2, 3, 1))).toEqual(Array.from(raw));
    expect(unfilterPng(raw.subarray(0, 11), 2, 2, 3, 1)).toBeNull();
    expect(unfilterPng(raw, 2, 2, 3, 2)).not.toBeNull();
  });

  it('undoes TIFF predictor 2 per row', () => {
    const raw = new Uint8Array([10, 20, 30, 5, 5, 5, 1, 2, 3, 4, 4, 4]);
    expect(Array.from(unfilterPng(raw, 2, 2, 3, 2))).toEqual([10, 20, 30, 15, 25, 35, 1, 2, 3, 5, 6, 7]);
  });

  it('undoes PNG None, Sub, Up, Average, and Paeth rows', () => {
    // 2x1 abu-abu, tiap kasus satu baris dengan filter berbeda di atas baris nol.
    const none = unfilterPng(new Uint8Array([0, 10, 20]), 2, 1, 1, 15);
    expect(Array.from(none)).toEqual([10, 20]);

    const sub = unfilterPng(new Uint8Array([0, 10, 20, 1, 25, 10]), 2, 2, 1, 15);
    expect(Array.from(sub)).toEqual([10, 20, 25, 35]);

    const up = unfilterPng(new Uint8Array([0, 10, 20, 2, 5, 5]), 2, 2, 1, 12);
    expect(Array.from(up)).toEqual([10, 20, 15, 25]);

    const avg = unfilterPng(new Uint8Array([0, 10, 20, 3, 10, 8]), 2, 2, 1, 13);
    expect(Array.from(avg)).toEqual([10, 20, 15, 25]);

    const paeth = unfilterPng(new Uint8Array([0, 10, 20, 4, 10, 10]), 2, 2, 1, 14);
    expect(Array.from(paeth)).toEqual([10, 20, 20, 30]);
  });

  it('returns null for a bad filter byte or truncated PNG-predicted data', () => {
    expect(unfilterPng(new Uint8Array([5, 10, 20]), 2, 1, 1, 10)).toBeNull();
    expect(unfilterPng(new Uint8Array([0, 10, 20, 1, 25]), 2, 2, 1, 10)).toBeNull();
  });
});
