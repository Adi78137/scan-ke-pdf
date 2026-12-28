export const MIN_CROP = 0.05;

export function createPage(file, id) {
  return { id, file, name: file.name, rotation: 0, crop: null };
}

export function normalizeRotation(deg) {
  return ((deg % 360) + 360) % 360;
}

export function rotatePage(pages, id, delta) {
  return pages.map((p) => (p.id === id ? { ...p, rotation: normalizeRotation(p.rotation + delta) } : p));
}

export function movePage(pages, from, to) {
  if (from < 0 || from >= pages.length || to < 0 || to >= pages.length || from === to) return pages;
  const next = pages.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function removePage(pages, id) {
  return pages.filter((p) => p.id !== id);
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round4 = (v) => Math.round(v * 10000) / 10000;

export function clampCrop(crop) {
  if (!crop) return null;
  const w = clamp(Number(crop.w) || 0, MIN_CROP, 1);
  const h = clamp(Number(crop.h) || 0, MIN_CROP, 1);
  const x = clamp(Number(crop.x) || 0, 0, 1 - w);
  const y = clamp(Number(crop.y) || 0, 0, 1 - h);
  return { x: round4(x), y: round4(y), w: round4(w), h: round4(h) };
}

export function setCrop(pages, id, crop) {
  const next = clampCrop(crop);
  const isFull = next && next.x <= 0.0005 && next.y <= 0.0005 && next.w >= 0.999 && next.h >= 0.999;
  const value = isFull ? null : next;
  return pages.map((p) => (p.id === id ? { ...p, crop: value } : p));
}

const pad = (n) => String(n).padStart(2, '0');

export function defaultFilename(date = new Date()) {
  return `scan-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

// Windows menolak nama file yang mengandung karakter ini.
const INVALID_FILENAME = /[\\/:*?"<>|\u0000-\u001f]/g;

export function pdfFilename(input, date = new Date()) {
  let base = String(input ?? '').trim().replace(/\.pdf$/i, '');
  base = base.replace(INVALID_FILENAME, '-').replace(/\s+/g, ' ').replace(/^[.\-\s]+|[.\-\s]+$/g, '');
  base = base.slice(0, 80).replace(/[.\-\s]+$/g, '');
  if (!/[\p{L}\p{N}]/u.test(base)) base = defaultFilename(date);
  return `${base}.pdf`;
}
