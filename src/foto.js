// Aturan murni untuk Kecilkan Foto: target ukuran, pencarian resolusi/kualitas, dan nama file.
import { fitImageSize } from './compress.js';

export const MIN_TARGET_KB = 10;
export const MAX_TARGET_KB = 51200;
export const DEFAULT_TARGET_KB = 600;
export const MIN_SIDE = 160;
export const START_QUALITY = 0.82;
export const HIGH_QUALITIES = [0.88, 0.93];
export const LOW_QUALITIES = [0.72, 0.62, 0.52, 0.42, 0.34, 0.26, 0.2];
const MAX_ROUNDS = 8;

// 1 KB dihitung 1.000 byte supaya hasil tetap aman di situs yang memakai 1 KB = 1.024 byte.
export function targetBytes(kb) {
  return Math.floor(kb * 1000);
}

export function parseTargetKb(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const kb = Number(text);
  if (!Number.isFinite(kb) || kb < MIN_TARGET_KB || kb > MAX_TARGET_KB) return null;
  return kb;
}

// Cari JPEG terbesar yang muat target: mulai dari resolusi penuh pada kualitas 0,82,
// perkecil dimensi sesuai rasio ukuran, lalu coba naikkan kualitas di dimensi yang muat.
// Kalau resolusi minimum masih kurang kecil, kualitas diturunkan bertahap.
export async function shrinkToTarget({ width, height, target, encode, minSide = MIN_SIDE }) {
  const longest = Math.max(width, height);
  let side = longest;
  let dims = { width, height };
  let result = await encode(dims.width, dims.height, START_QUALITY);
  let rounds = 0;
  while (result.size > target && side > minSide && rounds < MAX_ROUNDS) {
    rounds += 1;
    const factor = Math.sqrt(target / result.size) * 0.97;
    const nextSide = Math.max(minSide, Math.min(Math.floor(side * Math.min(0.9, factor)), side - 1));
    side = nextSide;
    dims = fitImageSize(width, height, side);
    result = await encode(dims.width, dims.height, START_QUALITY);
  }

  if (result.size <= target) {
    let best = { ...result, width: dims.width, height: dims.height, quality: START_QUALITY, fits: true };
    for (const quality of HIGH_QUALITIES) {
      const higher = await encode(dims.width, dims.height, quality);
      if (higher.size > target) break;
      best = { ...higher, width: dims.width, height: dims.height, quality, fits: true };
    }
    return best;
  }

  let smallest = { ...result, width: dims.width, height: dims.height, quality: START_QUALITY, fits: false };
  for (const quality of LOW_QUALITIES) {
    const lower = await encode(dims.width, dims.height, quality);
    if (lower.size <= target) {
      return { ...lower, width: dims.width, height: dims.height, quality, fits: true };
    }
    if (lower.size < smallest.size) {
      smallest = { ...lower, width: dims.width, height: dims.height, quality, fits: false };
    }
  }
  return smallest;
}

const INVALID_FILENAME = /[\\/:*?"<>|\u0000-\u001f]/g;
const IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;

function cleanName(input) {
  return String(input ?? '')
    .trim()
    .replace(IMAGE_EXT, '')
    .replace(INVALID_FILENAME, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
    .slice(0, 80)
    .replace(/[.\-\s]+$/g, '');
}

export function defaultFotoBase(sourceName) {
  const base = cleanName(sourceName);
  return `${/[\p{L}\p{N}]/u.test(base) ? base : 'foto'}-kecil`;
}

export function fotoFilename(input, sourceName, ext = '.jpg') {
  let base = cleanName(input);
  if (!/[\p{L}\p{N}]/u.test(base)) base = defaultFotoBase(sourceName);
  return `${base}${ext}`;
}

export function fotoExtension(file) {
  const type = String(file?.type ?? '').toLowerCase();
  if (type === 'image/png') return '.png';
  if (type === 'image/webp') return '.webp';
  return '.jpg';
}
