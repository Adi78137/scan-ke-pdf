import { describe, it, expect } from 'vitest';
import {
  DEFAULT_TARGET_KB,
  MAX_TARGET_KB,
  MIN_SIDE,
  MIN_TARGET_KB,
  START_QUALITY,
  defaultFotoBase,
  fotoExtension,
  fotoFilename,
  parseTargetKb,
  shrinkToTarget,
  targetBytes,
} from '../src/foto.js';

describe('target ukuran foto', () => {
  it('menghitung KB sebagai 1.000 byte supaya aman di batas unggah', () => {
    expect(targetBytes(600)).toBe(600000);
    expect(targetBytes(10)).toBe(10000);
    expect(targetBytes(600.5)).toBe(600500);
  });

  it('menerima target dalam rentang dan menolak yang tidak sah', () => {
    expect(DEFAULT_TARGET_KB).toBe(600);
    expect(parseTargetKb('600')).toBe(600);
    expect(parseTargetKb(' 450 ')).toBe(450);
    expect(parseTargetKb(MIN_TARGET_KB)).toBe(MIN_TARGET_KB);
    expect(parseTargetKb(MAX_TARGET_KB)).toBe(MAX_TARGET_KB);
    for (const bad of ['', '  ', 'abc', '9', '51201', '-5', 'Infinity', null, undefined, '600 KB']) {
      expect(parseTargetKb(bad)).toBeNull();
    }
  });
});

describe('nama file foto', () => {
  it('menambah -kecil ke nama sumber dan membuang akhiran gambar', () => {
    expect(defaultFotoBase('KTP.jpg')).toBe('KTP-kecil');
    expect(defaultFotoBase('foto.PNG')).toBe('foto-kecil');
    expect(defaultFotoBase('IMG_0042.HEIC')).toBe('IMG_0042-kecil');
    expect(defaultFotoBase('foto.heif')).toBe('foto-kecil');
    expect(fotoFilename('IMG_0042', 'IMG_0042.HEIC', '.jpg')).toBe('IMG_0042.jpg');
    expect(fotoFilename('ktp-kecil', 'KTP.jpg')).toBe('ktp-kecil.jpg');
    expect(fotoFilename('foto.png', 'foto.png', '.jpg')).toBe('foto.jpg');
    expect(fotoFilename('kartu', 'KTP.jpg', '.png')).toBe('kartu.png');
  });

  it('membersihkan karakter tidak sah dan jatuh ke nama cadangan', () => {
    expect(defaultFotoBase('a/b:c?.jpg')).toBe('a-b-c-kecil');
    expect(defaultFotoBase('.jpg')).toBe('foto-kecil');
    expect(fotoFilename('   ', 'KTP.jpg')).toBe('KTP-kecil.jpg');
    expect(fotoFilename('***', 'KTP.jpg')).toBe('KTP-kecil.jpg');
    expect(fotoFilename('a/b', 'x.jpg')).toBe('a-b.jpg');
    expect(defaultFotoBase(`${'a'.repeat(100)}.jpg`)).toBe(`${'a'.repeat(80)}-kecil`);
  });

  it('memilih akhiran asli hanya untuk file yang tidak dikompres ulang', () => {
    expect(fotoExtension({ type: 'image/jpeg' })).toBe('.jpg');
    expect(fotoExtension({ type: 'image/png' })).toBe('.png');
    expect(fotoExtension({ type: 'image/webp' })).toBe('.webp');
    expect(fotoExtension({ type: '' })).toBe('.jpg');
    expect(fotoExtension(null)).toBe('.jpg');
  });
});

// Encoder palsu: ukuran sebanding dengan jumlah piksel dan kualitas, seperti JPEG sungguhan.
function fakeEncoder({ perPixel = 0.35, floor = 1000 } = {}) {
  const calls = [];
  const encode = async (width, height, quality) => {
    const size = Math.round(floor + width * height * perPixel * quality);
    calls.push({ width, height, quality, size });
    return { size, blob: { size, width, height, quality } };
  };
  return { encode, calls };
}

describe('shrinkToTarget', () => {
  it('mempertahankan resolusi penuh dan kualitas 0,82 bila sudah muat', async () => {
    // 12 MP: 0,82 = 2.968 byte, 0,88 = 3.112 byte; target 3.000 byte.
    const { encode } = fakeEncoder({ perPixel: 0.0002 });
    const res = await shrinkToTarget({ width: 4000, height: 3000, target: 3000, encode });
    expect(res.fits).toBe(true);
    expect(res.width).toBe(4000);
    expect(res.height).toBe(3000);
    expect(res.quality).toBe(START_QUALITY);
    expect(res.size).toBeLessThanOrEqual(3000);
    expect(res.blob.size).toBe(res.size);
  });

  it('menaikkan kualitas ke 0,88 lalu 0,93 selama masih muat di resolusi penuh', async () => {
    const { encode } = fakeEncoder({ perPixel: 0.0002 });
    const mid = await shrinkToTarget({ width: 4000, height: 3000, target: 3200, encode });
    expect(mid.width).toBe(4000);
    expect(mid.quality).toBe(0.88);
    expect(mid.size).toBeLessThanOrEqual(3200);

    const high = await shrinkToTarget({ width: 4000, height: 3000, target: 5000, encode });
    expect(high.width).toBe(4000);
    expect(high.quality).toBe(0.93);
    expect(high.size).toBeLessThanOrEqual(5000);
  });

  it('memperkecil dimensi secara proporsional saat foto 12 MP harus masuk 600 KB', async () => {
    const { encode, calls } = fakeEncoder();
    const res = await shrinkToTarget({ width: 4000, height: 3000, target: 600000, encode });
    expect(res.fits).toBe(true);
    expect(res.size).toBeLessThanOrEqual(600000);
    expect(res.width).toBeLessThan(4000);
    expect(res.height).toBeLessThan(3000);
    expect(res.quality).toBeGreaterThanOrEqual(START_QUALITY);
    expect(Math.abs(res.width / res.height - 4 / 3)).toBeLessThan(0.01);
    expect(calls.length).toBeLessThanOrEqual(5);
    // Percobaan pertama memang kelebihan; hasil akhir tidak.
    expect(calls[0].size).toBeGreaterThan(600000);
  });

  it('menjaga sisi terpanjang pada foto potret', async () => {
    const { encode } = fakeEncoder();
    const res = await shrinkToTarget({ width: 3000, height: 4000, target: 600000, encode });
    expect(res.fits).toBe(true);
    expect(res.size).toBeLessThanOrEqual(600000);
    expect(res.width).toBeLessThanOrEqual(res.height);
    expect(Math.abs(res.width / res.height - 3 / 4)).toBeLessThan(0.01);
  });

  it('menurunkan kualitas di resolusi minimum bila target sangat kecil', async () => {
    const { encode } = fakeEncoder({ floor: 200 });
    const res = await shrinkToTarget({ width: 4000, height: 3000, target: 5000, encode });
    expect(res.fits).toBe(true);
    expect(res.width).toBe(MIN_SIDE);
    expect(res.height).toBe(120);
    expect(res.quality).toBeLessThan(START_QUALITY);
    expect(res.size).toBeLessThanOrEqual(5000);
  });

  it('tidak pernah memperbesar foto kecil yang sudah di bawah resolusi minimum', async () => {
    const { encode } = fakeEncoder({ floor: 0, perPixel: 1 });
    const res = await shrinkToTarget({ width: 100, height: 80, target: 2000, encode });
    expect(res.fits).toBe(true);
    expect(res.width).toBe(100);
    expect(res.height).toBe(80);
    expect(res.size).toBeLessThanOrEqual(2000);
  });

  it('melaporkan gagal dengan hasil terkecil bila target mustahil dicapai', async () => {
    const { encode, calls } = fakeEncoder({ floor: 200 });
    const res = await shrinkToTarget({ width: 4000, height: 3000, target: 1000, encode });
    expect(res.fits).toBe(false);
    expect(res.width).toBe(MIN_SIDE);
    expect(res.quality).toBe(0.2);
    expect(res.size).toBeGreaterThan(1000);
    expect(calls.every((c) => c.size > 1000)).toBe(true);
  });
});
