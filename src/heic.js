// Deteksi HEIC/HEIF dari 12 byte pertama supaya decoder (libheif WASM) tidak ikut termuat
// untuk foto biasa.

const HEIC_BRANDS = new Set(['mif1', 'msf1', 'heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs']);

export function isHeicBytes(bytes) {
  if (!bytes || bytes.length < 12) return false;
  // Kotak 'ftyp' di offset 4, merek utama di offset 8.
  if (bytes[4] !== 0x66 || bytes[5] !== 0x74 || bytes[6] !== 0x79 || bytes[7] !== 0x70) return false;
  const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  return HEIC_BRANDS.has(brand);
}

export async function isHeic(file) {
  if (!file || typeof file.slice !== 'function') return false;
  try {
    return isHeicBytes(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  } catch {
    return false;
  }
}

export function jpegName(name) {
  const text = String(name ?? '').trim() || 'foto';
  return /\.(heic|heif)$/i.test(text) ? text.replace(/\.(heic|heif)$/i, '.jpg') : `${text}.jpg`;
}
