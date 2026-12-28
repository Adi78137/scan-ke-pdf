import { describe, it, expect } from 'vitest';
import {
  MIN_CROP,
  createPage,
  normalizeRotation,
  rotatePage,
  movePage,
  removePage,
  clampCrop,
  setCrop,
  defaultFilename,
  pdfFilename,
} from '../src/state.js';

const page = (id) => ({ id, file: { name: `${id}.jpg` }, name: `${id}.jpg`, rotation: 0, crop: null });
const pageList = () => [page('a'), page('b'), page('c')];
const fixedDate = new Date(2026, 11, 28, 9, 5);

describe('createPage', () => {
  it('starts unrotated and uncropped', () => {
    const file = { name: 'surat.jpg' };
    expect(createPage(file, 'p1')).toEqual({ id: 'p1', file, name: 'surat.jpg', rotation: 0, crop: null });
  });
});

describe('normalizeRotation', () => {
  it('keeps rotation within 0..270', () => {
    expect(normalizeRotation(360)).toBe(0);
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(180)).toBe(180);
  });
});

describe('rotatePage', () => {
  it('rotates clockwise and returns to start after four turns', () => {
    let pages = pageList();
    for (let i = 0; i < 4; i += 1) pages = rotatePage(pages, 'b', 90);
    expect(pages[1].rotation).toBe(0);
  });

  it('rotates counter-clockwise from zero to 270', () => {
    const pages = rotatePage(pageList(), 'a', -90);
    expect(pages[0].rotation).toBe(270);
    expect(pages[1].rotation).toBe(0);
  });

  it('does not mutate the input', () => {
    const pages = pageList();
    rotatePage(pages, 'a', 90);
    expect(pages[0].rotation).toBe(0);
  });

  it('ignores unknown ids', () => {
    const pages = pageList();
    expect(rotatePage(pages, 'zzz', 90).map((p) => p.rotation)).toEqual([0, 0, 0]);
  });
});

describe('movePage', () => {
  it('moves a page forward and backward', () => {
    expect(movePage(pageList(), 0, 2).map((p) => p.id)).toEqual(['b', 'c', 'a']);
    expect(movePage(pageList(), 2, 0).map((p) => p.id)).toEqual(['c', 'a', 'b']);
  });

  it('returns the same list for no-op or out-of-range indexes', () => {
    const pages = pageList();
    expect(movePage(pages, 1, 1)).toBe(pages);
    expect(movePage(pages, -1, 0)).toBe(pages);
    expect(movePage(pages, 0, 3)).toBe(pages);
    expect(movePage(pages, 5, 0)).toBe(pages);
  });
});

describe('removePage', () => {
  it('removes only the matching page', () => {
    expect(removePage(pageList(), 'b').map((p) => p.id)).toEqual(['a', 'c']);
  });
});

describe('clampCrop', () => {
  it('returns null for no crop', () => {
    expect(clampCrop(null)).toBeNull();
    expect(clampCrop(undefined)).toBeNull();
  });

  it('pulls a rectangle back inside the image', () => {
    expect(clampCrop({ x: -0.2, y: 0.9, w: 0.5, h: 0.5 })).toEqual({ x: 0, y: 0.5, w: 0.5, h: 0.5 });
    expect(clampCrop({ x: 0.98, y: 0.98, w: 0.5, h: 0.5 })).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
  });

  it('enforces a minimum size', () => {
    const c = clampCrop({ x: 0.94, y: 0.2, w: 0.001, h: 0.01 });
    expect(c).toEqual({ x: 0.94, y: 0.2, w: MIN_CROP, h: MIN_CROP });
    expect(clampCrop({ x: 0.99, y: 0.99, w: 0.001, h: 0.001 })).toEqual({ x: 0.95, y: 0.95, w: MIN_CROP, h: MIN_CROP });
  });
});

describe('setCrop', () => {
  it('stores a clamped crop and resets with null', () => {
    let pages = setCrop(pageList(), 'b', { x: 0.1, y: 0.1, w: 0.5, h: 0.6 });
    expect(pages[1].crop).toEqual({ x: 0.1, y: 0.1, w: 0.5, h: 0.6 });
    pages = setCrop(pages, 'b', null);
    expect(pages[1].crop).toBeNull();
  });

  it('treats a full-image crop as no crop', () => {
    const pages = setCrop(pageList(), 'a', { x: 0, y: 0, w: 1, h: 1 });
    expect(pages[0].crop).toBeNull();
  });
});

describe('defaultFilename', () => {
  it('formats a local timestamp with zero padding', () => {
    expect(defaultFilename(fixedDate)).toBe('scan-2026-12-28-0905');
    expect(defaultFilename(new Date(2026, 0, 2, 23, 59))).toBe('scan-2026-01-02-2359');
  });
});

describe('pdfFilename', () => {
  it('uses the default when the input is empty', () => {
    expect(pdfFilename('', fixedDate)).toBe('scan-2026-12-28-0905.pdf');
    expect(pdfFilename('   ', fixedDate)).toBe('scan-2026-12-28-0905.pdf');
  });

  it('replaces characters Windows forbids', () => {
    expect(pdfFilename('Surat: Undangan / RT', fixedDate)).toBe('Surat- Undangan - RT.pdf');
    expect(pdfFilename('surat: penting*?', fixedDate)).toBe('surat- penting.pdf');
  });

  it('does not duplicate the .pdf suffix', () => {
    expect(pdfFilename('laporan.PDF', fixedDate)).toBe('laporan.pdf');
    expect(pdfFilename('scan.final.pdf', fixedDate)).toBe('scan.final.pdf');
  });

  it('falls back to the default when nothing usable is left', () => {
    expect(pdfFilename('???', fixedDate)).toBe('scan-2026-12-28-0905.pdf');
    expect(pdfFilename('...', fixedDate)).toBe('scan-2026-12-28-0905.pdf');
  });

  it('trims spaces and dots at both ends', () => {
    expect(pdfFilename('  arsip...  ', fixedDate)).toBe('arsip.pdf');
  });
});
