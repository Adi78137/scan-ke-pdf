// Deteksi kertas di foto dan kembalikan kotak potong ternormalisasi, atau null kalau ragu.
// Koordinat mengikuti bitmap hasil orientasi EXIF (sama dengan crop halaman).

const WORK_DIM = 256;
const MIN_AREA = 0.05;
const MAX_AREA = 0.9;
const MAX_BBOX = 0.96;
const MIN_RING = 0.78;
const MIN_SEP = 20;
const MIN_QUAD = 0.93;
const MAX_ASPECT = 5.5;
const GROW_RATIO = 0.6;
const GROW_FLOOR = 28;

// Kertas itu terang dan hampir netral. RGB abu-abu yang kena bayangan tetap netral,
// sedangkan kayu, kain, dan benda berwarna turun skornya karena saturasi.
function paperScore(r, g, b) {
  const mx = Math.max(r, g, b);
  if (mx <= 0) return 0;
  const sat = (mx - Math.min(r, g, b)) / mx;
  return mx * (1 - sat) * (1 - sat);
}

function boxBlur3(src, width, height) {
  const n = width * height;
  const tmp = new Float32Array(n);
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const a = src[row + Math.max(0, x - 1)];
      const b = src[row + x];
      const c = src[row + Math.min(width - 1, x + 1)];
      tmp[row + x] = (a + b + c) / 3;
    }
  }
  const out = new Float32Array(n);
  for (let y = 0; y < height; y += 1) {
    const r0 = Math.max(0, y - 1) * width;
    const r1 = y * width;
    const r2 = Math.min(height - 1, y + 1) * width;
    for (let x = 0; x < width; x += 1) out[r1 + x] = (tmp[r0 + x] + tmp[r1 + x] + tmp[r2 + x]) / 3;
  }
  return out;
}

function otsu(scores) {
  const hist = new Float64Array(256);
  for (let i = 0; i < scores.length; i += 1) {
    hist[Math.min(255, Math.max(0, Math.round(scores[i])))] += 1;
  }
  const total = scores.length;
  let sum = 0;
  for (let i = 0; i < 256; i += 1) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

function convexHull(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of points) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = points.length - 1; i >= 0; i -= 1) {
    const p = points[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function polygonArea(hull) {
  let a = 0;
  for (let i = 0; i < hull.length; i += 1) {
    const p = hull[i];
    const q = hull[(i + 1) % hull.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

// Luas segi empat terbesar di dalam hull (buang sudut yang paling sedikit kehilangan luas).
// Kertas yang terhalang benda atau menyatu dengan bayangan punya hull yang tidak segi empat.
function quadFill(hull) {
  const pts = hull.slice();
  if (pts.length <= 4) return 1;
  let area = polygonArea(pts);
  while (pts.length > 4) {
    let bestI = 0;
    let bestLoss = Infinity;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[(i - 1 + pts.length) % pts.length];
      const b = pts[i];
      const c = pts[(i + 1) % pts.length];
      const loss = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      if (loss < bestLoss) {
        bestLoss = loss;
        bestI = i;
      }
    }
    pts.splice(bestI, 1);
    area -= bestLoss;
  }
  const hullArea = polygonArea(hull);
  return hullArea > 0 ? area / hullArea : 0;
}

function minAreaAspect(hull) {
  let best = { area: Infinity, aspect: Infinity };
  for (let i = 0; i < hull.length; i += 1) {
    const p = hull[i];
    const q = hull[(i + 1) % hull.length];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const ux = dx / len;
    const uy = dy / len;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const h of hull) {
      const u = h[0] * ux + h[1] * uy;
      const v = -h[0] * uy + h[1] * ux;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const w = maxU - minU;
    const h = maxV - minV;
    const area = w * h;
    if (area < best.area) {
      best = { area, aspect: Math.max(w, h) / Math.max(1e-6, Math.min(w, h)) };
    }
  }
  return best.aspect;
}

export function detectPaperCrop(data, width, height) {
  const n = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 24 || height < 24) return null;
  if (!data || data.length < n * 4) return null;

  const raw = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i += 1, p += 4) raw[i] = paperScore(data[p], data[p + 1], data[p + 2]);
  const scores = boxBlur3(raw, width, height);
  const T = otsu(scores);

  const strong = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) strong[i] = scores[i] > T ? 1 : 0;

  // Kalau cincin terluar foto sudah hampir semuanya kertas, foto ini sudah full-bleed.
  const ringW = Math.max(1, Math.round(Math.min(width, height) * 0.02));
  let ringTotal = 0;
  let ringPaper = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x >= ringW && y >= ringW && x < width - ringW && y < height - ringW) continue;
      ringTotal += 1;
      ringPaper += strong[y * width + x];
    }
  }
  if (ringPaper / ringTotal >= MIN_RING) return null;

  // Komponen terhubung (4 tetangga) dari mask kuat.
  const labels = new Int32Array(n);
  const stack = new Int32Array(n);
  const comps = [];
  let nextLabel = 0;
  for (let start = 0; start < n; start += 1) {
    if (!strong[start] || labels[start]) continue;
    const label = ++nextLabel;
    let sp = 0;
    stack[sp++] = start;
    labels[start] = label;
    let area = 0;
    let x0 = width;
    let x1 = -1;
    let y0 = height;
    let y1 = -1;
    while (sp) {
      const idx = stack[--sp];
      const x = idx % width;
      const y = (idx - x) / width;
      area += 1;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && strong[idx - 1] && !labels[idx - 1]) {
        labels[idx - 1] = label;
        stack[sp++] = idx - 1;
      }
      if (x < width - 1 && strong[idx + 1] && !labels[idx + 1]) {
        labels[idx + 1] = label;
        stack[sp++] = idx + 1;
      }
      if (y > 0 && strong[idx - width] && !labels[idx - width]) {
        labels[idx - width] = label;
        stack[sp++] = idx - width;
      }
      if (y < height - 1 && strong[idx + width] && !labels[idx + width]) {
        labels[idx + width] = label;
        stack[sp++] = idx + width;
      }
    }
    comps.push({ label, area, x0, x1, y0, y1 });
  }
  if (!comps.length) return null;
  comps.sort((a, b) => b.area - a.area);
  const main = comps[0];

  // Pertumbuhan hysteresis ke piksel yang lebih redup (bayangan di atas kertas),
  // supaya sisi kertas yang kena bayangan tidak ikut terpotong.
  const weakT = Math.max(T * GROW_RATIO, GROW_FLOOR);
  const grown = new Uint8Array(n);
  const absorbed = new Set();
  let sp = 0;
  for (let i = 0; i < n; i += 1) {
    if (labels[i] === main.label) {
      grown[i] = 1;
      stack[sp++] = i;
    }
  }
  while (sp) {
    const idx = stack[--sp];
    const x = idx % width;
    const candidates = [];
    if (x > 0) candidates.push(idx - 1);
    if (x < width - 1) candidates.push(idx + 1);
    if (idx >= width) candidates.push(idx - width);
    if (idx < n - width) candidates.push(idx + width);
    for (const j of candidates) {
      if (grown[j] || scores[j] <= weakT) continue;
      if (labels[j] && labels[j] !== main.label) absorbed.add(labels[j]);
      grown[j] = 1;
      stack[sp++] = j;
    }
  }

  const meanOutside = (inRegion) => {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < n; i += 1) {
      if (inRegion(i)) continue;
      sum += scores[i];
      count += 1;
    }
    return count ? sum / count : 0;
  };
  const grownOut = meanOutside((i) => grown[i] === 1);
  const strongOut = meanOutside((i) => labels[i] === main.label);

  const evaluate = (isGrown) => {
    const inRegion = isGrown ? (i) => grown[i] === 1 : (i) => labels[i] === main.label;
    let area = 0;
    let x0 = width;
    let x1 = -1;
    let y0 = height;
    let y1 = -1;
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      if (!inRegion(i)) continue;
      const x = i % width;
      const y = (i - x) / width;
      area += 1;
      sum += scores[i];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const areaFrac = area / n;
    if (areaFrac < MIN_AREA || areaFrac > MAX_AREA) return null;
    const touches = Number(x0 === 0) + Number(x1 === width - 1) + Number(y0 === 0) + Number(y1 === height - 1);
    if (touches > 1) return null;
    if (sum / area - (isGrown ? grownOut : strongOut) < MIN_SEP) return null;

    // Komponen terang lain di luar kotak kandidat berarti ada kertas kedua atau barang mencolok.
    const boxArea = (x1 - x0 + 1) * (y1 - y0 + 1);
    if (boxArea / n > MAX_BBOX) return null;
    for (const o of comps) {
      if (o === main || o.area < Math.max(0.08 * area, 0.003 * n)) continue;
      if (isGrown && absorbed.has(o.label)) continue;
      let inside = 0;
      for (let i = 0; i < n; i += 1) {
        if (labels[i] !== o.label) continue;
        const x = i % width;
        const y = (i - x) / width;
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) inside += 1;
      }
      if (inside / o.area < 0.5) return null;
    }

    const pts = [];
    for (let i = 0; i < n; i += 1) {
      if (inRegion(i)) pts.push([i % width, Math.floor(i / width)]);
    }
    const hull = convexHull(pts);
    if (hull.length < 4) return null;
    if (quadFill(hull) < MIN_QUAD) return null;
    if (minAreaAspect(hull) > MAX_ASPECT) return null;

    // Longgarkan 1 piksel kerja supaya garis tepi kertas tidak ikut terpotong.
    const px0 = Math.max(0, x0 - 1);
    const py0 = Math.max(0, y0 - 1);
    const px1 = Math.min(width - 1, x1 + 1);
    const py1 = Math.min(height - 1, y1 + 1);
    const pw = px1 - px0 + 1;
    const ph = py1 - py0 + 1;
    if (pw >= width && ph >= height) return null;
    return {
      x: Math.round((px0 / width) * 10000) / 10000,
      y: Math.round((py0 / height) * 10000) / 10000,
      w: Math.round((pw / width) * 10000) / 10000,
      h: Math.round((ph / height) * 10000) / 10000,
    };
  };

  return evaluate(true) ?? evaluate(false);
}

// Ambil piksel dari bitmap yang sudah di-decode (sudah mengikuti rotasi EXIF) dan perkecil
// supaya deteksi cepat. Mengembalikan null kalau canvas tidak tersedia.
export function bitmapPixels(bitmap, maxDim = WORK_DIM) {
  if (!bitmap || !bitmap.width || !bitmap.height) return null;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  return { data: ctx.getImageData(0, 0, width, height).data, width, height };
}

// Utilitas sinkron supaya gampang dipakai di addFiles tanpa await tambahan.
export function detectBitmapCrop(bitmap) {
  const px = bitmapPixels(bitmap);
  return px ? detectPaperCrop(px.data, px.width, px.height) : null;
}
