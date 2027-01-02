// Ubah HEIC/HEIF jadi JPEG di browser: decoder libheif (WASM) berjalan di worker terpisah
// dan baru diunduh saat ada file HEIC.
import HeicWorker from './heic-worker.js?worker';
import { jpegName } from './heic.js';

let worker = null;
let seq = 0;
const pending = new Map();

function failPending(message) {
  const err = new Error(message);
  for (const job of pending.values()) job.reject(err);
  pending.clear();
}

function getWorker() {
  if (worker) return worker;
  worker = new HeicWorker();
  worker.onmessage = (event) => {
    const { id, bitmap, error } = event.data;
    const job = pending.get(id);
    if (!job) {
      bitmap?.close?.();
      return;
    }
    pending.delete(id);
    if (error) job.reject(new Error(error));
    else job.resolve(bitmap);
  };
  worker.onerror = (event) => {
    worker?.terminate();
    worker = null;
    failPending(event.message || 'Gagal memuat pengubah HEIC');
  };
  return worker;
}

function decodeHeic(file) {
  return new Promise((resolve, reject) => {
    file.arrayBuffer().then(
      (buffer) => {
        let w;
        try {
          w = getWorker();
        } catch (err) {
          reject(err);
          return;
        }
        const id = ++seq;
        pending.set(id, { resolve, reject });
        w.postMessage({ id, buffer }, [buffer]);
      },
      reject,
    );
  });
}

// Gambar ulang di kanvas berlatar putih lalu tulis sebagai JPEG: rotasi sudah diterapkan
// decoder, metadata (GPS, kamera) hilang, dan bagian transparan jadi putih.
export async function convertHeicToJpeg(file, quality = 0.95) {
  const bitmap = await decodeHeic(file);
  const canvas = document.createElement('canvas');
  try {
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D tidak tersedia');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal mengubah foto jadi JPEG'))), 'image/jpeg', quality);
    });
    return new File([blob], jpegName(file.name), { type: 'image/jpeg' });
  } finally {
    bitmap.close?.();
    canvas.width = 0;
    canvas.height = 0;
  }
}
