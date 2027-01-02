import { decodeImage } from './image.js';
import { isHeic } from './heic.js';
import { convertHeicToJpeg } from './heic-convert.js';
import { formatSize } from './compress.js';
import {
  MAX_TARGET_KB,
  MIN_SIDE,
  MIN_TARGET_KB,
  defaultFotoBase,
  fotoExtension,
  fotoFilename,
  parseTargetKb,
  shrinkToTarget,
  targetBytes,
} from './foto.js';

const $ = (id) => document.getElementById(id);
const els = {
  dropzone: $('foto-dropzone'),
  input: $('foto-file-input'),
  notice: $('foto-notice'),
  filePanel: $('foto-file'),
  fileName: $('foto-file-name'),
  fileInfo: $('foto-file-info'),
  change: $('foto-change'),
  exportPanel: $('foto-export'),
  filename: $('foto-filename'),
  suffix: $('foto-suffix'),
  target: $('foto-target'),
  btn: $('foto-btn'),
  progress: $('foto-progress'),
};

const state = {
  file: null,
  jpeg: null, // hasil ubahan HEIC ke JPEG; null untuk foto biasa
  size: 0,
  width: 0,
  height: 0,
  busy: false,
  loading: false,
};

const toolActive = () => !$('tool-foto').hidden;

function setNotice(text = '', kind = 'info') {
  els.notice.hidden = !text;
  els.notice.textContent = text;
  els.notice.classList.toggle('is-error', kind === 'error');
}

function clearProgress() {
  if (state.busy) return;
  els.progress.hidden = true;
  els.progress.textContent = '';
}

function syncDropzone() {
  els.dropzone.classList.toggle('is-busy', state.busy || state.loading);
}

function setBusy(busy) {
  state.busy = busy;
  els.btn.disabled = busy;
  els.btn.textContent = busy ? 'Mengecilkan…' : 'Kecilkan Foto';
  els.filename.disabled = busy;
  els.target.disabled = busy;
  els.change.disabled = busy;
  syncDropzone();
}

function isImageFile(file) {
  const type = String(file?.type ?? '').toLowerCase();
  return type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file?.name ?? '');
}

// Akhiran mengikuti hasil: foto yang sudah di bawah target diunduh apa adanya,
// sedangkan foto yang dikompres atau berasal dari HEIC selalu ditulis ulang sebagai JPEG.
function syncSuffix() {
  const kb = parseTargetKb(els.target.value);
  const original = !!state.file && !state.jpeg && kb !== null && state.size <= targetBytes(kb);
  els.suffix.textContent = original ? fotoExtension(state.file) : '.jpg';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function openPicker() {
  if (state.busy || state.loading) return;
  els.input.click();
}

async function loadFile(file) {
  if (!file || state.busy || state.loading) return;
  if (!isImageFile(file)) {
    setNotice('File harus berupa foto JPG, PNG, WebP, atau HEIC.', 'error');
    return;
  }
  state.loading = true;
  syncDropzone();
  setNotice('Memeriksa foto…');
  els.filePanel.hidden = true;
  els.exportPanel.hidden = true;
  els.progress.hidden = true;
  els.progress.textContent = '';
  state.file = null;
  state.jpeg = null;
  try {
    let jpeg = null;
    if (await isHeic(file)) {
      setNotice('Mengubah HEIC ke JPEG…');
      jpeg = await convertHeicToJpeg(file, 0.95);
    }
    const bmp = await decodeImage(jpeg ?? file);
    try {
      state.width = bmp.width;
      state.height = bmp.height;
    } finally {
      bmp.close();
    }
    state.file = file;
    state.jpeg = jpeg;
    state.size = file.size;

    els.fileName.textContent = file.name || 'foto';
    els.fileName.title = file.name || 'foto';
    els.fileInfo.textContent = `${state.width} × ${state.height} px · ${formatSize(file.size)}`;
    els.filename.value = defaultFotoBase(file.name || 'foto');
    els.filePanel.hidden = false;
    els.exportPanel.hidden = false;
    syncSuffix();
    setNotice('');
  } catch {
    state.file = null;
    state.jpeg = null;
    els.filePanel.hidden = true;
    els.exportPanel.hidden = true;
    setNotice('Tidak bisa membaca foto ini. Pastikan filenya JPG, PNG, WebP, atau HEIC yang tidak rusak.', 'error');
  } finally {
    state.loading = false;
    syncDropzone();
  }
}

async function handleShrink() {
  if (state.busy || state.loading || !state.file) return;
  const kb = parseTargetKb(els.target.value);
  if (kb === null) {
    setNotice(`Target ukuran harus antara ${MIN_TARGET_KB} dan ${MAX_TARGET_KB} KB.`, 'error');
    els.target.focus();
    return;
  }
  const limit = targetBytes(kb);
  const targetLabel = `${String(kb).replace('.', ',')} KB`;
  const sourceName = state.file.name || 'foto';
  const editedName = els.filename.value;
  const originalSize = state.size;
  const converted = state.jpeg;

  if (!converted && originalSize <= limit) {
    const filename = fotoFilename(editedName, sourceName, fotoExtension(state.file));
    downloadBlob(state.file, filename);
    els.progress.hidden = false;
    els.progress.textContent = `Foto sudah di bawah target ${targetLabel}. File asli diunduh tanpa diubah: ${filename} (${formatSize(originalSize)}).`;
    setNotice('');
    return;
  }

  const filename = fotoFilename(editedName, sourceName, '.jpg');
  // HEIC yang hasil ubahannya sudah muat target diunduh langsung tanpa dikompres ulang.
  if (converted && converted.size <= limit) {
    downloadBlob(converted, filename);
    els.progress.hidden = false;
    els.progress.textContent = `Foto siap diunduh: ${filename} (${formatSize(originalSize)} → ${formatSize(converted.size)}, HEIC ke JPEG, ${state.width} × ${state.height} px).`;
    setNotice('');
    return;
  }

  setBusy(true);
  els.progress.hidden = false;
  els.progress.textContent = 'Mengecilkan foto…';
  setNotice('');
  let bitmap = null;
  const canvas = document.createElement('canvas');
  const encode = async (width, height, quality) => {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D tidak tersedia');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Latar putih supaya PNG transparan tidak jadi hitam di JPEG.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal mengubah foto jadi JPEG'))), 'image/jpeg', quality);
    });
    return { blob, size: blob.size };
  };
  try {
    // Rotasi EXIF diterapkan saat decode, lalu metadata hilang karena digambar ulang ke canvas.
    bitmap = await decodeImage(converted ?? state.file);
    const result = await shrinkToTarget({ width: bitmap.width, height: bitmap.height, target: limit, encode, minSide: MIN_SIDE });
    if (!result.fits) {
      els.progress.textContent = `Belum bisa mencapai target ${targetLabel}. Hasil terkecil ${formatSize(result.size)} pada ${result.width} × ${result.height} px. Coba target lebih besar.`;
      return;
    }
    downloadBlob(result.blob, filename);
    els.progress.textContent = `Foto siap diunduh: ${filename} (${formatSize(originalSize)} → ${formatSize(result.size)}${converted ? ', HEIC ke JPEG' : ''}, ${result.width} × ${result.height} px).`;
  } catch (err) {
    console.error(err);
    els.progress.hidden = true;
    setNotice('Gagal mengecilkan foto. Coba lagi atau pakai foto lain.', 'error');
  } finally {
    bitmap?.close();
    canvas.width = 0;
    canvas.height = 0;
    setBusy(false);
  }
}

let started = false;

export function initFoto() {
  if (started) return;
  started = true;

  els.dropzone.addEventListener('click', openPicker);
  els.dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  });
  els.input.addEventListener('change', () => {
    const file = els.input.files?.[0];
    els.input.value = '';
    loadFile(file);
  });
  els.change.addEventListener('click', openPicker);
  els.btn.addEventListener('click', handleShrink);
  els.filename.addEventListener('input', clearProgress);
  els.target.addEventListener('input', () => {
    clearProgress();
    syncSuffix();
  });

  const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  window.addEventListener('dragover', (e) => {
    if (!toolActive() || !hasFiles(e) || state.busy || state.loading) return;
    e.preventDefault();
    els.dropzone.classList.add('is-dragover');
  });
  window.addEventListener('dragleave', (e) => {
    if (e.relatedTarget === null) els.dropzone.classList.remove('is-dragover');
  });
  window.addEventListener('drop', (e) => {
    if (!toolActive() || !hasFiles(e)) return;
    e.preventDefault();
    els.dropzone.classList.remove('is-dragover');
    if (state.busy || state.loading) return;
    loadFile(e.dataTransfer.files?.[0]);
  });
}
