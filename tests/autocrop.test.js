import { describe, it, expect } from 'vitest';
import { detectPaperCrop } from '../src/autocrop.js';

const PAPER = [244, 241, 233];

const WOOD = (x, y) => {
  const v = Math.sin(x * 0.11 + y * 0.037) * 10 + Math.sin(y * 0.09) * 6;
  return [118 + v, 80 + v * 0.7, 52 + v * 0.5];
};
const CLOTH = (x) => {
  const v = Math.sin(x * 0.05) * 7;
  return [42 + v, 84 + v, 150 + v];
};
const LIGHT_DESK = (x, y) => {
  const v = Math.sin(x * 0.13 + y * 0.07) * 2;
  return [208 + v, 206 + v, 200 + v];
};

function setPx(data, w, x, y, [r, g, b]) {
  const p = (y * w + x) * 4;
  data[p] = r;
  data[p + 1] = g;
  data[p + 2] = b;
  data[p + 3] = 255;
}

function makeScene(w, h, bg) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) setPx(data, w, x, y, bg(x, y));
  }
  return data;
}

function fillRect(data, w, h, { x, y, w: rw, h: rh, color }) {
  for (let py = Math.max(0, Math.floor(y)); py < Math.min(h, Math.ceil(y + rh)); py += 1) {
    for (let px = Math.max(0, Math.floor(x)); px < Math.min(w, Math.ceil(x + rw)); px += 1) setPx(data, w, px, py, color);
  }
}

function fillEllipse(data, w, h, cx, cy, rx, ry, color) {
  for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(h, Math.ceil(cy + ry)); y += 1) {
    for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(w, Math.ceil(cx + rx)); x += 1) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPx(data, w, x, y, color);
    }
  }
}

// Kertas dengan baris teks; x,y pojok kiri atas kotak pembatas sebelum diputar.
function paintPaper(data, w, h, { x, y, w: pw, h: ph, angle = 0, lines = true, blocks = [] }) {
  const cx = x + pw / 2;
  const cy = y + ph / 2;
  const a = (angle * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const reach = Math.hypot(pw, ph) / 2 + 2;
  const x0 = Math.max(0, Math.floor(cx - reach));
  const x1 = Math.min(w - 1, Math.ceil(cx + reach));
  const y0 = Math.max(0, Math.floor(cy - reach));
  const y1 = Math.min(h - 1, Math.ceil(cy + reach));
  for (let py = y0; py <= y1; py += 1) {
    for (let px = x0; px <= x1; px += 1) {
      const dx = px + 0.5 - cx;
      const dy = py + 0.5 - cy;
      const lx = dx * cos + dy * sin + pw / 2;
      const ly = -dx * sin + dy * cos + ph / 2;
      if (lx < 0 || ly < 0 || lx >= pw || ly >= ph) continue;
      const fx = lx / pw;
      const fy = ly / ph;
      let color = PAPER;
      const block = blocks.find((b) => fx >= b.x && fx <= b.x + b.w && fy >= b.y && fy <= b.y + b.h);
      if (block) color = block.color;
      else if (lines) {
        const row = Math.floor((fy - 0.12) / 0.042);
        const rowY = fy - (0.12 + row * 0.042);
        const len = 0.4 + ((row * 37) % 40) / 100;
        if (row >= 0 && row < 18 && rowY >= 0 && rowY <= 0.012 && fx >= 0.1 && fx <= 0.1 + len) color = [55, 55, 62];
      }
      setPx(data, w, px, py, color);
    }
  }
}

function cropOf(data, w, h) {
  const crop = detectPaperCrop(data, w, h);
  expect(crop).not.toBeNull();
  for (const k of ['x', 'y', 'w', 'h']) expect(typeof crop[k]).toBe('number');
  return crop;
}

function expectRect(crop, rect, w, h, tolerance = 0.025) {
  expect(crop.x).toBeCloseTo(rect.x / w, 1);
  expect(Math.abs(crop.x - rect.x / w)).toBeLessThan(tolerance);
  expect(Math.abs(crop.y - rect.y / h)).toBeLessThan(tolerance);
  expect(Math.abs(crop.w - rect.w / w)).toBeLessThan(tolerance);
  expect(Math.abs(crop.h - rect.h / h)).toBeLessThan(tolerance);
}

describe('detectPaperCrop', () => {
  it('crops a paper sheet on a dark wooden desk', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, WOOD);
    const paper = { x: 160, y: 120, w: 280, h: 560 };
    paintPaper(data, w, h, paper);
    const crop = cropOf(data, w, h);
    expectRect(crop, paper, w, h);
    expect(crop.w * crop.h).toBeLessThan(0.4);
  });

  it('crops a paper sheet on blue cloth', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, CLOTH);
    const paper = { x: 150, y: 140, w: 300, h: 540 };
    paintPaper(data, w, h, paper);
    expectRect(cropOf(data, w, h), paper, w, h);
  });

  it('keeps the shadowed side of the paper inside the crop', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, WOOD);
    const paper = { x: 160, y: 120, w: 280, h: 560 };
    paintPaper(data, w, h, paper);
    // Bayangan jatuh di seluruh sisi kanan foto, termasuk sebagian kertas.
    for (let y = 0; y < h; y += 1) {
      for (let x = 255; x < w; x += 1) {
        const p = (y * w + x) * 4;
        data[p] *= 0.45;
        data[p + 1] *= 0.45;
        data[p + 2] *= 0.45;
      }
    }
    const crop = cropOf(data, w, h);
    expect(crop.x).toBeLessThan(paper.x / w + 0.025);
    expect(crop.x + crop.w).toBeGreaterThan((paper.x + paper.w) / w - 0.03);
    expect(crop.w).toBeGreaterThan(0.42);
  });

  it('crops a tilted paper to its bounding box', () => {
    const w = 600;
    const h = 800;
    const angle = 8;
    const paper = { x: 170, y: 130, w: 260, h: 540 };
    const data = makeScene(w, h, WOOD);
    paintPaper(data, w, h, { ...paper, angle });
    const crop = cropOf(data, w, h);
    const a = (angle * Math.PI) / 180;
    const bw = paper.w * Math.cos(a) + paper.h * Math.sin(a);
    const bh = paper.w * Math.sin(a) + paper.h * Math.cos(a);
    const bx = paper.x + paper.w / 2 - bw / 2;
    const by = paper.y + paper.h / 2 - bh / 2;
    expect(Math.abs(crop.x - bx / w)).toBeLessThan(0.025);
    expect(Math.abs(crop.y - by / h)).toBeLessThan(0.025);
    expect(Math.abs(crop.w - bw / w)).toBeLessThan(0.025);
    expect(Math.abs(crop.h - bh / h)).toBeLessThan(0.025);
    expect(crop.w).toBeLessThan(0.75);
  });

  it('ignores text, a colored header and a dark table block on the paper', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, WOOD);
    const paper = { x: 160, y: 120, w: 280, h: 560 };
    paintPaper(data, w, h, {
      ...paper,
      blocks: [
        { x: 0.1, y: 0.05, w: 0.42, h: 0.035, color: [160, 50, 60] },
        { x: 0.08, y: 0.45, w: 0.84, h: 0.12, color: [66, 74, 96] },
      ],
    });
    expectRect(cropOf(data, w, h), paper, w, h);
  });

  it('crops a paper that runs off one edge of the photo', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, WOOD);
    paintPaper(data, w, h, { x: 160, y: 300, w: 280, h: 600 });
    const crop = cropOf(data, w, h);
    expect(crop.x).toBeLessThan(0.3);
    expect(crop.x + crop.w).toBeGreaterThan(0.7);
    expect(crop.y).toBeGreaterThan(0.34);
    expect(crop.y + crop.h).toBeGreaterThan(0.97);
    expect(crop.w * crop.h).toBeLessThan(0.75);
  });

  it('leaves a full-bleed scan untouched', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, () => PAPER);
    fillRect(data, w, h, { x: 30, y: 30, w: w - 60, h: h - 60, color: [244, 241, 233] });
    for (let i = 0; i < 4; i += 1) {
      const inset = 30 + i * 4;
      fillRect(data, w, h, { x: inset, y: inset, w: w - inset * 2, h: 4, color: [35, 35, 40] });
      fillRect(data, w, h, { x: inset, y: h - inset - 4, w: w - inset * 2, h: 4, color: [35, 35, 40] });
      fillRect(data, w, h, { x: inset, y: inset, w: 4, h: h - inset * 2, color: [35, 35, 40] });
      fillRect(data, w, h, { x: w - inset - 4, y: inset, w: 4, h: h - inset * 2, color: [35, 35, 40] });
    }
    fillRect(data, w, h, { x: 200, y: 90, w: 180, h: 16, color: [200, 70, 80] });
    for (let i = 0; i < 20; i += 1) {
      fillRect(data, w, h, { x: 100, y: 160 + i * 26, w: 260 + ((i * 53) % 140), h: 6, color: [60, 60, 66] });
    }
    expect(detectPaperCrop(data, w, h)).toBeNull();
  });

  it('leaves low-contrast paper on a near-white bedsheet untouched', () => {
    const w = 600;
    const h = 800;
    const sheet = (x, y) => {
      const v = Math.sin(x * 0.13 + y * 0.07) * 1.5;
      return [236 + v, 233 + v, 226 + v];
    };
    const data = makeScene(w, h, sheet);
    paintPaper(data, w, h, { x: 160, y: 120, w: 280, h: 560, lines: false });
    // Putih di atas putih: batas kertas terlalu tipis untuk dipotong otomatis.
    expect(detectPaperCrop(data, w, h)).toBeNull();
  });

  it('leaves the photo whole when there are two papers', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, WOOD);
    paintPaper(data, w, h, { x: 30, y: 150, w: 250, h: 500 });
    paintPaper(data, w, h, { x: 320, y: 150, w: 250, h: 500 });
    expect(detectPaperCrop(data, w, h)).toBeNull();
  });

  it('leaves a round white plate on a wooden desk untouched', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, WOOD);
    fillEllipse(data, w, h, 300, 400, 150, 150, PAPER);
    expect(detectPaperCrop(data, w, h)).toBeNull();
  });

  it('leaves the photo whole when a bright window sits next to the paper', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, WOOD);
    paintPaper(data, w, h, { x: 160, y: 250, w: 280, h: 470 });
    fillRect(data, w, h, { x: 40, y: 30, w: 200, h: 120, color: [250, 250, 248] });
    expect(detectPaperCrop(data, w, h)).toBeNull();
  });

  it('leaves a dark object on a light desk untouched', () => {
    const w = 600;
    const h = 800;
    const data = makeScene(w, h, LIGHT_DESK);
    fillRect(data, w, h, { x: 200, y: 250, w: 200, h: 300, color: [40, 42, 50] });
    expect(detectPaperCrop(data, w, h)).toBeNull();
  });

  it('leaves a tiny paper and a uniform image untouched', () => {
    const w = 600;
    const h = 800;
    const small = makeScene(w, h, WOOD);
    paintPaper(small, w, h, { x: 280, y: 380, w: 40, h: 50 });
    expect(detectPaperCrop(small, w, h)).toBeNull();

    const uniform = makeScene(w, h, () => [128, 128, 128]);
    expect(detectPaperCrop(uniform, w, h)).toBeNull();
  });

  it('rejects inputs that are too small or malformed', () => {
    expect(detectPaperCrop(new Uint8ClampedArray(20 * 20 * 4), 20, 20)).toBeNull();
    expect(detectPaperCrop(new Uint8ClampedArray(40 * 40 * 4 - 4), 40, 40)).toBeNull();
    expect(detectPaperCrop(null, 40, 40)).toBeNull();
    expect(detectPaperCrop(new Uint8ClampedArray(40 * 40 * 4), 40.5, 40)).toBeNull();
  });
});
