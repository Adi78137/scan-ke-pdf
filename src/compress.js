// Aturan murni untuk Kompres PDF: preset, batas ukuran gambar, nama file, dan unfilter PNG.

export const PRESETS = {
  hemat: { dpi: 120, quality: 0.6 },
  seimbang: { dpi: 150, quality: 0.76 },
  tajam: { dpi: 200, quality: 0.86 },
};
export const DEFAULT_PRESET = 'seimbang';
export const MAX_IMAGE_DIM = 4096;
export const MIN_IMAGE_DIM = 64;
export const MIN_IMAGE_BYTES = 8192;
export const MIN_IMAGE_SIDE = 128;

// Batas sisi terpanjang gambar (px) dari DPI preset dan sisi halaman terpanjang (inci).
export function targetCap(dpi, maxPageLongIn) {
  const px = Math.round((Number(maxPageLongIn) || 0) * dpi);
  return Math.min(MAX_IMAGE_DIM, Math.max(MIN_IMAGE_DIM, px));
}

// Perkecil gambar agar sisi terpanjang <= cap; tidak pernah memperbesar.
export function fitImageSize(width, height, cap) {
  const longest = Math.max(width, height);
  if (!cap || longest <= cap) return { width, height };
  const scale = cap / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const INVALID_FILENAME = /[\\/:*?"<>|\u0000-\u001f]/g;

function cleanName(input) {
  return String(input ?? '')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(INVALID_FILENAME, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\-\s]+|[.\-\s]+$/g, '')
    .slice(0, 80)
    .replace(/[.\-\s]+$/g, '');
}

export function defaultCompressBase(sourceName) {
  const base = cleanName(sourceName);
  return `${/[\p{L}\p{N}]/u.test(base) ? base : 'dokumen'}-kompres`;
}

export function compressFilename(input, sourceName) {
  let base = cleanName(input);
  if (!/[\p{L}\p{N}]/u.test(base)) base = defaultCompressBase(sourceName);
  return `${base}.pdf`;
}

export function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Buang segmen APP1 (EXIF) dari JPEG supaya browser tidak memutar piksel mengikuti EXIF;
// penampil PDF menampilkan piksel apa adanya. Kembalikan data asli bila strukturnya tidak dikenal.
export function stripJpegExif(data) {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return data;
  const kept = [];
  let runStart = 0;
  let pos = 2;
  let dropped = false;
  while (pos + 1 < data.length) {
    if (data[pos] !== 0xff) return data;
    const markerStart = pos;
    let m = pos + 1;
    while (m < data.length && data[m] === 0xff) m += 1;
    if (m >= data.length) return data;
    const marker = data[m];
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      pos = m + 1;
      continue;
    }
    if (m + 2 >= data.length) return data;
    const length = (data[m + 1] << 8) | data[m + 2];
    const end = m + 1 + length;
    if (length < 2 || end > data.length) return data;
    if (marker === 0xe1) {
      if (markerStart > runStart) kept.push(data.subarray(runStart, markerStart));
      runStart = end;
      dropped = true;
    }
    pos = end;
  }
  if (!dropped) return data;
  if (runStart < data.length) kept.push(data.subarray(runStart));
  const out = new Uint8Array(kept.reduce((n, part) => n + part.length, 0));
  let offset = 0;
  for (const part of kept) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
};

// Kembalikan piksel mentah (width*height*colors) dari data FlateDecode PDF, atau null bila tidak didukung.
export function unfilterPng(data, width, height, colors, predictor = 1) {
  const stride = width * colors;
  const size = stride * height;
  if (predictor === 1) {
    if (data.length < size) return null;
    return data.slice(0, size);
  }
  if (predictor === 2) {
    if (data.length < size) return null;
    const out = data.slice(0, size);
    for (let y = 0; y < height; y += 1) {
      const base = y * stride;
      for (let i = colors; i < stride; i += 1) out[base + i] = (out[base + i] + out[base + i - colors]) & 255;
    }
    return out;
  }
  if (predictor < 10 || predictor > 15) return null;
  const rowLen = stride + 1;
  if (data.length < rowLen * height) return null;
  const out = new Uint8Array(size);
  for (let y = 0; y < height; y += 1) {
    const src = y * rowLen;
    const cur = y * stride;
    const filter = data[src];
    if (filter > 4) return null;
    for (let i = 0; i < stride; i += 1) {
      const raw = data[src + 1 + i];
      const left = i >= colors ? out[cur + i - colors] : 0;
      const up = y > 0 ? out[cur - stride + i] : 0;
      const upLeft = y > 0 && i >= colors ? out[cur - stride + i - colors] : 0;
      let value;
      if (filter === 0) value = raw;
      else if (filter === 1) value = raw + left;
      else if (filter === 2) value = raw + up;
      else if (filter === 3) value = raw + ((left + up) >> 1);
      else value = raw + paeth(left, up, upLeft);
      out[cur + i] = value & 255;
    }
  }
  return out;
}
