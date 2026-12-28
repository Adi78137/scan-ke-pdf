import { describe, it, expect } from 'vitest';
import { cleanJpeg, fitScale, rotatedSize, sharpenPixels, sourceRect } from '../src/image.js';

describe('sourceRect', () => {
  it('uses the whole image when there is no crop', () => {
    expect(sourceRect(null, 1000, 800)).toEqual({ sx: 0, sy: 0, sw: 1000, sh: 800 });
  });

  it('maps a normalized crop to pixels', () => {
    expect(sourceRect({ x: 0.1, y: 0.2, w: 0.5, h: 0.5 }, 1000, 800)).toEqual({ sx: 100, sy: 160, sw: 500, sh: 400 });
  });

  it('never leaves the image and keeps at least one pixel', () => {
    const r = sourceRect({ x: 0.995, y: 0.995, w: 0.05, h: 0.05 }, 100, 100);
    expect(r.sx).toBeLessThanOrEqual(99);
    expect(r.sy).toBeLessThanOrEqual(99);
    expect(r.sx + r.sw).toBeLessThanOrEqual(100);
    expect(r.sy + r.sh).toBeLessThanOrEqual(100);
    expect(r.sw).toBeGreaterThanOrEqual(1);
    expect(r.sh).toBeGreaterThanOrEqual(1);
  });
});

describe('rotatedSize', () => {
  it('swaps width and height only for 90 and 270 degrees', () => {
    expect(rotatedSize(400, 300, 0)).toEqual({ width: 400, height: 300 });
    expect(rotatedSize(400, 300, 90)).toEqual({ width: 300, height: 400 });
    expect(rotatedSize(400, 300, 180)).toEqual({ width: 400, height: 300 });
    expect(rotatedSize(400, 300, 270)).toEqual({ width: 300, height: 400 });
    expect(rotatedSize(400, 300, -90)).toEqual({ width: 300, height: 400 });
  });
});

describe('fitScale', () => {
  it('shrinks only when the longest side exceeds the limit', () => {
    expect(fitScale(4000, 3000, 3000)).toBe(0.75);
    expect(fitScale(3000, 6000, 3000)).toBe(0.5);
    expect(fitScale(1000, 1000, 3000)).toBe(1);
    expect(fitScale(5000, 4000, null)).toBe(1);
  });
});

function solidRgba(width, height, value = 128) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
    data[i + 3] = 255;
  }
  return data;
}

describe('sharpenPixels', () => {
  it('leaves a flat area unchanged', () => {
    const data = solidRgba(5, 5, 128);
    sharpenPixels(data, 5, 5, 0.14);
    expect([...data].every((v, i) => (i % 4 === 3 ? v === 255 : v === 128))).toBe(true);
  });

  it('brightens a pixel brighter than its neighbours and darkens a darker one', () => {
    const width = 5;
    const data = solidRgba(5, 5, 100);
    const center = (2 * width + 2) * 4;
    data[center] = data[center + 1] = data[center + 2] = 170;
    data[center + 3] = 255;
    sharpenPixels(data, 5, 5, 0.14);
    expect(data[center]).toBe(209);
    expect(data[center + 1]).toBe(209);
    expect(data[center + 3]).toBe(255);

    const darkData = solidRgba(5, 5, 150);
    darkData[center] = darkData[center + 1] = darkData[center + 2] = 60;
    sharpenPixels(darkData, 5, 5, 0.14);
    expect(darkData[center]).toBe(10);
  });

  it('does not touch edge or corner pixels and keeps alpha', () => {
    const data = solidRgba(5, 5, 128);
    const center = (2 * 5 + 2) * 4;
    data[center] = data[center + 1] = data[center + 2] = 250;
    data[0] = 250; // pojok kiri atas
    data[4] = 10; // tepi atas
    const edge = [];
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        if (x === 0 || y === 0 || x === 4 || y === 4) edge.push((y * 5 + x) * 4);
      }
    }
    const before = edge.map((i) => [data[i], data[i + 1], data[i + 2], data[i + 3]]);
    sharpenPixels(data, 5, 5, 0.14);
    expect(edge.map((i) => [data[i], data[i + 1], data[i + 2], data[i + 3]])).toEqual(before);
    expect(data[center]).toBe(255);
    expect(data[center + 3]).toBe(255);
  });

  it('returns an unchanged copy when amount is zero', () => {
    const data = solidRgba(5, 5, 128);
    data[3 * 4 + 4 + 0] = 240;
    const original = Uint8ClampedArray.from(data);
    sharpenPixels(data, 5, 5, 0);
    expect(Array.from(data)).toEqual(Array.from(original));
  });
});

// Susun JPEG minimal: SOI, APP0, [APP1 Exif], SOS + data, EOI.
function fakeJpeg(orientation, littleEndian = true) {
  const parts = [new Uint8Array([0xff, 0xd8])];
  parts.push(new Uint8Array([0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46])); // APP0 "JF"
  if (orientation) {
    const payload = new Uint8Array(32);
    payload.set([0x45, 0x78, 0x69, 0x66, 0, 0], 0); // "Exif\0\0"
    const view = new DataView(payload.buffer);
    payload[6] = littleEndian ? 0x49 : 0x4d;
    payload[7] = payload[6];
    view.setUint16(8, 42, littleEndian);
    view.setUint32(10, 8, littleEndian);
    view.setUint16(14, 1, littleEndian);
    view.setUint16(16, 0x0112, littleEndian);
    view.setUint16(18, 3, littleEndian);
    view.setUint32(20, 1, littleEndian);
    view.setUint16(24, orientation, littleEndian);
    const seg = new Uint8Array(4 + payload.length);
    seg.set([0xff, 0xe1, 0, 2 + payload.length], 0);
    seg.set(payload, 4);
    parts.push(seg);
  }
  parts.push(new Uint8Array([0xff, 0xda, 0x00, 0x03, 0x7b, 0x7b, 0x7b, 0xff, 0xd9]));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

describe('cleanJpeg', () => {
  it('reads orientation 1 when there is no EXIF and keeps the scan data', () => {
    const res = cleanJpeg(fakeJpeg(0));
    expect(res.orientation).toBe(1);
    expect(Array.from(res.bytes)).toEqual(Array.from(fakeJpeg(0)));
  });

  it('reads EXIF orientation 6 in both byte orders and strips the APP1 segment', () => {
    for (const littleEndian of [true, false]) {
      const res = cleanJpeg(fakeJpeg(6, littleEndian));
      expect(res.orientation).toBe(6);
      expect(Array.from(res.bytes)).toEqual(Array.from(fakeJpeg(0)));
      expect(res.bytes.length).toBeLessThan(fakeJpeg(6, littleEndian).length);
    }
  });

  it('keeps a normal orientation from EXIF', () => {
    expect(cleanJpeg(fakeJpeg(1)).orientation).toBe(1);
  });

  it('returns null for non-JPEG or truncated files', () => {
    expect(cleanJpeg(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    const full = fakeJpeg(6);
    expect(cleanJpeg(full.subarray(0, 30))).toBeNull();
    expect(cleanJpeg(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
  });
});
