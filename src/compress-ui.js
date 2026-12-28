import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef } from 'pdf-lib';
import {
  DEFAULT_PRESET,
  MIN_IMAGE_BYTES,
  MIN_IMAGE_SIDE,
  PRESETS,
  compressFilename,
  defaultCompressBase,
  fitImageSize,
  formatSize,
  stripJpegExif,
  targetCap,
  unfilterPng,
} from './compress.js';

const $ = (id) => document.getElementById(id);
const els = {
  dropzone: $('compress-dropzone'),
  input: $('compress-file-input'),
  notice: $('compress-notice'),
  filePanel: $('compress-file'),
  fileName: $('compress-file-name'),
  fileInfo: $('compress-file-info'),
  change: $('compress-change'),
  exportPanel: $('compress-export'),
  filename: $('compress-filename'),
  btn: $('compress-btn'),
  progress: $('compress-progress'),
};
const presetInputs = [...document.querySelectorAll('input[name="compress-preset"]')];

const state = {
  bytes: null,
  name: '',
  size: 0,
  analysis: null,
  preset: DEFAULT_PRESET,
  busy: false,
  loading: false,
};

const NAME = (s) => PDFName.of(s);
const toolActive = () => !$('tool-kompres').hidden;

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
  els.btn.textContent = busy ? 'Mengompres…' : 'Kompres PDF';
  els.filename.disabled = busy;
  els.change.disabled = busy;
  for (const input of presetInputs) input.disabled = busy;
  syncDropzone();
}

function isPdfFile(file) {
  return file?.type === 'application/pdf' || /\.pdf$/i.test(file?.name ?? '');
}

function loadErrorMessage(err) {
  const msg = String(err?.message ?? err ?? '');
  if (/encrypt|password/i.test(msg)) {
    return 'PDF ini terkunci password atau terenkripsi, jadi belum bisa dikompres. Buka kuncinya dulu, lalu coba lagi.';
  }
  if (/kosong|empty/i.test(msg)) return 'PDF ini tidak punya halaman.';
  return 'Tidak bisa membaca PDF ini. Pastikan filenya tidak rusak dan benar-benar PDF.';
}

// ---------- Pembacaan gambar di dalam PDF ----------

const lookupName = (dict, key) => {
  const v = dict.lookup(NAME(key));
  return v instanceof PDFName ? v.asString() : null;
};

const lookupNumber = (dict, key) => {
  const v = dict.lookup(NAME(key));
  return v instanceof PDFNumber ? v.asNumber() : null;
};

// 'ok' dengan info gambar, 'unsupported' (dihitung & diumumkan), atau 'ignore' (terlalu kecil/bukan gambar).
function classifyImage(obj) {
  if (!(obj instanceof PDFRawStream)) return 'ignore';
  const d = obj.dict;
  if (lookupName(d, 'Subtype') !== '/Image') return 'ignore';
  const width = lookupNumber(d, 'Width');
  const height = lookupNumber(d, 'Height');
  if (!width || !height || width < 1 || height < 1) return 'unsupported';
  if (Math.max(width, height) < MIN_IMAGE_SIDE || obj.contents.length < MIN_IMAGE_BYTES) return 'ignore';

  if (d.has(NAME('SMask')) || d.has(NAME('Mask')) || d.has(NAME('ImageMask')) || d.has(NAME('Decode'))) {
    return 'unsupported';
  }
  if (lookupNumber(d, 'BitsPerComponent') !== 8) return 'unsupported';
  const cs = lookupName(d, 'ColorSpace');
  if (cs !== '/DeviceRGB' && cs !== '/DeviceGray') return 'unsupported';
  const colors = cs === '/DeviceRGB' ? 3 : 1;
  const filter = lookupName(d, 'Filter');

  if (filter === '/DCTDecode') {
    if (d.has(NAME('DecodeParms'))) return 'unsupported';
    return { kind: 'jpeg', width, height, colors };
  }
  if (filter === '/FlateDecode') {
    const parms = d.lookup(NAME('DecodeParms'));
    if (parms && !(parms instanceof PDFDict)) return 'unsupported';
    const predictor = parms ? lookupNumber(parms, 'Predictor') ?? 1 : 1;
    const parmColors = parms ? lookupNumber(parms, 'Colors') : null;
    const parmBpc = parms ? lookupNumber(parms, 'BitsPerComponent') : null;
    const columns = parms ? lookupNumber(parms, 'Columns') : null;
    if (parmColors !== null && parmColors !== colors) return 'unsupported';
    if (parmBpc !== null && parmBpc !== 8) return 'unsupported';
    if (columns !== null && columns !== width) return 'unsupported';
    if (![1, 2, 10, 11, 12, 13, 14, 15].includes(predictor)) return 'unsupported';
    return { kind: 'flate', width, height, colors, predictor };
  }
  return 'unsupported';
}

// Gambar yang dirujuk sebagai SMask/Mask gambar lain tidak boleh diubah sendiri.
function collectMaskRefs(objects) {
  const masks = new Set();
  for (const [, obj] of objects) {
    const dict = obj instanceof PDFRawStream ? obj.dict : obj instanceof PDFDict ? obj : null;
    if (!dict) continue;
    for (const key of ['SMask', 'Mask']) {
      const value = dict.get(NAME(key));
      if (value instanceof PDFRef) masks.add(value.toString());
    }
  }
  return masks;
}

function scanImages(doc) {
  const objects = doc.context.enumerateIndirectObjects();
  const maskRefs = collectMaskRefs(objects);
  const candidates = [];
  let unsupported = 0;
  for (const [ref, obj] of objects) {
    if (maskRefs.has(ref.toString())) continue;
    const info = classifyImage(obj);
    if (info === 'unsupported') unsupported += 1;
    else if (info !== 'ignore') candidates.push({ ref, ...info });
  }
  return { candidates, unsupported };
}

function maxPageLongIn(doc) {
  let longest = 0;
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    longest = Math.max(longest, width, height);
  }
  return longest / 72;
}

async function analyzePdf(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  if (doc.getPageCount() === 0) throw new Error('PDF kosong');
  const { candidates, unsupported } = scanImages(doc);
  return { pages: doc.getPageCount(), candidates: candidates.length, unsupported };
}

// ---------- Kompresi gambar ----------

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('DecompressionStream tidak tersedia');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function encodeJpeg(source, width, height, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D tidak tersedia');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal mengubah gambar jadi JPEG'))), 'image/jpeg', quality);
    });
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

async function recompressJpeg(stream, info, { cap, quality }) {
  // EXIF dibuang dulu supaya orientasi mengikuti piksel apa adanya seperti penampil PDF.
  const raw = stripJpegExif(stream.contents);
  const blob = new Blob([raw], { type: 'image/jpeg' });
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.width !== info.width || bitmap.height !== info.height) throw new Error('Dimensi gambar tidak cocok');
    const target = fitImageSize(bitmap.width, bitmap.height, cap);
    const bytes = await encodeJpeg(bitmap, target.width, target.height, quality);
    return { bytes, width: target.width, height: target.height };
  } finally {
    bitmap.close();
  }
}

async function recompressFlate(stream, info, { cap, quality }) {
  const raw = await inflate(stream.contents);
  const pixels = unfilterPng(raw, info.width, info.height, info.colors, info.predictor);
  if (!pixels) throw new Error('Data gambar Flate tidak didukung');
  const rgba = new Uint8ClampedArray(info.width * info.height * 4);
  for (let p = 0, q = 0; p < pixels.length; p += info.colors, q += 4) {
    if (info.colors === 3) {
      rgba[q] = pixels[p];
      rgba[q + 1] = pixels[p + 1];
      rgba[q + 2] = pixels[p + 2];
    } else {
      rgba[q] = rgba[q + 1] = rgba[q + 2] = pixels[p];
    }
    rgba[q + 3] = 255;
  }
  const canvas = document.createElement('canvas');
  canvas.width = info.width;
  canvas.height = info.height;
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D tidak tersedia');
    ctx.putImageData(new ImageData(rgba, info.width, info.height), 0, 0);
    const target = fitImageSize(info.width, info.height, cap);
    const bytes = await encodeJpeg(canvas, target.width, target.height, quality);
    return { bytes, width: target.width, height: target.height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function replaceImage(doc, ref, oldStream, result) {
  const dict = doc.context.obj({
    Type: 'XObject',
    Subtype: 'Image',
    Width: result.width,
    Height: result.height,
    ColorSpace: 'DeviceRGB',
    BitsPerComponent: 8,
    Filter: 'DCTDecode',
  });
  const oc = oldStream.dict.get(NAME('OC'));
  if (oc) dict.set(NAME('OC'), oc);
  doc.context.assign(ref, PDFRawStream.of(dict, result.bytes));
}

async function compressPdf(sourceBytes, { preset, onProgress, onSaving }) {
  const cfg = PRESETS[preset] ?? PRESETS[DEFAULT_PRESET];
  const doc = await PDFDocument.load(sourceBytes, { updateMetadata: false });
  const cap = targetCap(cfg.dpi, maxPageLongIn(doc));
  const { candidates } = scanImages(doc);
  let compressed = 0;
  let skipped = 0;

  for (let i = 0; i < candidates.length; i += 1) {
    onProgress?.(i + 1, candidates.length);
    const item = candidates[i];
    const stream = doc.context.lookup(item.ref);
    if (!(stream instanceof PDFRawStream)) {
      skipped += 1;
      continue;
    }
    try {
      const options = { cap, quality: cfg.quality };
      const result =
        item.kind === 'jpeg'
          ? await recompressJpeg(stream, item, options)
          : await recompressFlate(stream, item, options);
      if (!result || result.bytes.length >= stream.contents.length) continue;
      replaceImage(doc, item.ref, stream, result);
      compressed += 1;
    } catch {
      skipped += 1;
    }
  }

  onSaving?.();
  const bytes = await doc.save();
  return { bytes, compressed, skipped };
}

// ---------- UI ----------

function openPicker() {
  if (state.busy || state.loading) return;
  els.input.click();
}

async function loadFile(file) {
  if (!file || state.busy || state.loading) return;
  if (!isPdfFile(file)) {
    setNotice('File harus berformat PDF (.pdf).', 'error');
    return;
  }
  state.loading = true;
  syncDropzone();
  setNotice('Memeriksa PDF…');
  els.filePanel.hidden = true;
  els.exportPanel.hidden = true;
  els.progress.hidden = true;
  state.bytes = null;
  state.analysis = null;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const analysis = await analyzePdf(bytes);
    state.bytes = bytes;
    state.name = file.name || 'dokumen.pdf';
    state.size = file.size;
    state.analysis = analysis;

    els.fileName.textContent = state.name;
    els.fileName.title = state.name;
    let info = `${analysis.pages} halaman · ${formatSize(file.size)}`;
    if (analysis.candidates > 0) {
      info += ` · ${analysis.candidates} foto bisa dikompres`;
      if (analysis.unsupported > 0) info += `, ${analysis.unsupported} gambar dilewati`;
    }
    els.fileInfo.textContent = info;
    els.filename.value = defaultCompressBase(state.name);
    els.progress.hidden = true;
    els.progress.textContent = '';
    els.filePanel.hidden = false;

    if (analysis.candidates > 0) {
      els.exportPanel.hidden = false;
      setNotice('');
    } else {
      els.exportPanel.hidden = true;
      setNotice(
        analysis.unsupported > 0
          ? 'Tidak ada foto yang bisa dikompres; gambar di PDF ini berformat khusus atau transparan.'
          : 'Tidak ada foto di PDF ini. Isinya teks semua, jadi ukurannya tidak bisa dikecilkan tanpa mengubah teks.',
      );
    }
  } catch (err) {
    state.bytes = null;
    state.analysis = null;
    els.filePanel.hidden = true;
    els.exportPanel.hidden = true;
    setNotice(loadErrorMessage(err), 'error');
  } finally {
    state.loading = false;
    syncDropzone();
  }
}

function downloadPdf(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function savingText(originalSize, outSize) {
  const ratio = (1 - outSize / originalSize) * 100;
  return ratio >= 10 ? `${Math.round(ratio)}%` : `${ratio.toFixed(1).replace('.', ',')}%`;
}

async function handleCompress() {
  if (state.busy || state.loading || !state.bytes || !state.analysis?.candidates) return;
  const source = state.bytes;
  const preset = state.preset;
  const outName = compressFilename(els.filename.value, state.name);
  const originalSize = source.length;

  setBusy(true);
  els.progress.hidden = false;
  els.progress.textContent = 'Menyiapkan gambar…';
  setNotice('');
  try {
    const result = await compressPdf(source, {
      preset,
      onProgress: (i, n) => {
        els.progress.textContent = `Memproses gambar ${i} dari ${n}…`;
      },
      onSaving: () => {
        els.progress.textContent = 'Menyusun PDF…';
      },
    });
    const outSize = result.bytes.length;
    if (result.compressed === 0) {
      els.progress.textContent = 'Tidak ada foto yang berhasil diperkecil. Coba preset lain atau file lain.';
      return;
    }
    if (outSize >= originalSize) {
      els.progress.textContent = `Hasil kompresi tidak lebih kecil dari file asli (${formatSize(originalSize)}), jadi file asli dibiarkan apa adanya.`;
      return;
    }
    downloadPdf(result.bytes, outName);
    let msg = `PDF siap diunduh: ${outName} (${formatSize(originalSize)} → ${formatSize(outSize)}, hemat ${savingText(originalSize, outSize)}).`;
    if (result.skipped > 0) msg += ` ${result.skipped} gambar dilewati.`;
    els.progress.textContent = msg;
  } catch (err) {
    console.error(err);
    els.progress.hidden = true;
    setNotice('Gagal mengompres PDF. Coba lagi atau pakai file lain.', 'error');
  } finally {
    setBusy(false);
  }
}

let started = false;

export function initCompress() {
  if (started) return;
  started = true;
  const checked = presetInputs.find((i) => i.checked);
  state.preset = checked && PRESETS[checked.value] ? checked.value : DEFAULT_PRESET;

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
  els.btn.addEventListener('click', handleCompress);
  els.filename.addEventListener('input', clearProgress);
  for (const input of presetInputs) {
    input.addEventListener('change', () => {
      state.preset = PRESETS[input.value] ? input.value : DEFAULT_PRESET;
      clearProgress();
    });
  }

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
