import { describe, it, expect } from 'vitest';
import { sourceRect, rotatedSize, fitScale } from '../src/image.js';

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
