import { describe, it, expect } from 'vitest';
import { isHeicBytes, jpegName } from '../src/heic.js';

function bytesOf(...parts) {
  const out = [];
  for (const part of parts) {
    if (typeof part === 'string') for (const ch of part) out.push(ch.charCodeAt(0));
    else for (const b of part) out.push(b);
  }
  return new Uint8Array(out);
}

const ftyp = (brand) => bytesOf([0, 0, 0, 24], 'ftyp', brand, [0, 0, 0, 0], 'mif1heic');

describe('deteksi HEIC', () => {
  it('mengenali merek utama HEIC/HEIF', () => {
    for (const brand of ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'heim', 'heis', 'hevm', 'hevs']) {
      expect(isHeicBytes(ftyp(brand)), brand).toBe(true);
    }
  });

  it('menolak JPEG, PNG, WebP, AVIF, dan data pendek', () => {
    const jpeg = bytesOf([0xff, 0xd8, 0xff, 0xe0], 'JFIF', [0, 1, 1, 0]);
    const png = bytesOf([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    const webp = bytesOf('RIFF', [0, 0, 0, 0], 'WEBP', 'VP8 ');
    for (const bad of [jpeg, png, webp, ftyp('avif'), ftyp('avis'), ftyp('jpgs'), new Uint8Array(11), null, undefined]) {
      expect(isHeicBytes(bad)).toBe(false);
    }
  });

  it('tidak salah mengenali kotak ftyp yang tidak di offset 4', () => {
    const shifted = bytesOf([0, 0], 'ftypheic', [0, 0, 0, 0]);
    expect(isHeicBytes(shifted)).toBe(false);
  });
});

describe('jpegName', () => {
  it('mengganti akhiran HEIC/HEIF dengan .jpg', () => {
    expect(jpegName('IMG_1234.HEIC')).toBe('IMG_1234.jpg');
    expect(jpegName('foto.heif')).toBe('foto.jpg');
    expect(jpegName('foto.HeIc')).toBe('foto.jpg');
  });

  it('menambahkan .jpg untuk nama lain dan nama cadangan untuk nama kosong', () => {
    expect(jpegName('foto.png')).toBe('foto.png.jpg');
    expect(jpegName('tanpa-akhiran')).toBe('tanpa-akhiran.jpg');
    expect(jpegName('')).toBe('foto.jpg');
    expect(jpegName('   ')).toBe('foto.jpg');
    expect(jpegName(null)).toBe('foto.jpg');
    expect(jpegName('a/b?.heic')).toBe('a/b?.jpg');
  });
});
