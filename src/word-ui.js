import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { buildDocx, buildWordDocument, defaultWordBase, itemsToLines, wordFilename } from './word.js';
import { formatSize } from './compress.js';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const $ = (id) => document.getElementById(id);
const els = {
  dropzone: $('word-dropzone'),
  input: $('word-file-input'),
  notice: $('word-notice'),
  filePanel: $('word-file'),
  fileName: $('word-file-name'),
  fileInfo: $('word-file-info'),
  change: $('word-change'),
  exportPanel: $('word-export'),
  filename: $('word-filename'),
  btn: $('word-btn'),
  progress: $('word-progress'),
};

const state = {
  name: '',
  pages: 0,
  textPages: 0,
  linePages: null,
  busy: false,
  loading: false,
};

const BOLD_NAME = /bold|black|heavy|semibold|demibold/i;
const ITALIC_NAME = /italic|oblique/i;
const toolActive = () => !$('tool-word').hidden;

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
  els.btn.textContent = busy ? 'Menyusun…' : 'Jadikan Word';
  els.filename.disabled = busy;
  els.change.disabled = busy;
  syncDropzone();
}

function isPdfFile(file) {
  return file?.type === 'application/pdf' || /\.pdf$/i.test(file?.name ?? '');
}

function loadErrorMessage(err) {
  const name = String(err?.name ?? '');
  const msg = String(err?.message ?? err ?? '');
  if (name === 'PasswordException' || /encrypt|password/i.test(msg)) {
    return 'PDF ini terkunci password atau terenkripsi, jadi belum bisa diubah ke Word. Buka kuncinya dulu, lalu coba lagi.';
  }
  if (/kosong|empty/i.test(msg)) return 'PDF ini tidak punya halaman.';
  return 'Tidak bisa membaca PDF ini. Pastikan filenya tidak rusak dan benar-benar PDF.';
}

function styleFromFont(font, style) {
  const names = [font?.loadedName, font?.name, font?.baseFontName].filter(Boolean).join(' ');
  const weight = Number(style?.fontWeight ?? font?.cssFontInfo?.fontWeight ?? 0);
  const family = style?.fontFamily ?? '';
  const slant = String(style?.fontStyle ?? '');
  return {
    bold: !!(font?.bold || font?.black || weight >= 600 || BOLD_NAME.test(names)),
    italic: !!(
      font?.italic ||
      font?.cssFontInfo?.italicAngle ||
      slant === 'italic' ||
      slant === 'oblique' ||
      ITALIC_NAME.test(names) ||
      ITALIC_NAME.test(family)
    ),
  };
}

async function readFontStyles(page, content) {
  const styles = new Map();
  let opListOk = false;
  try {
    // Objek font pdf.js baru terkirim ke halaman setelah operator list diminta.
    await page.getOperatorList();
    opListOk = true;
  } catch {
    opListOk = false;
  }
  for (const name of Object.keys(content.styles ?? {})) {
    let font = null;
    if (opListOk) {
      try {
        font = page.commonObjs.get(name);
      } catch {
        font = null;
      }
    }
    styles.set(name, styleFromFont(font, content.styles[name]));
  }
  return styles;
}

async function extractPdf(data) {
  const loadingTask = pdfjs.getDocument({ data, isEvalSupported: false, verbosity: 0 });
  try {
    const doc = await loadingTask.promise;
    const pages = doc.numPages;
    if (!pages) throw new Error('PDF kosong');
    const linePages = [];
    let textPages = 0;
    for (let n = 1; n <= pages; n += 1) {
      const page = await doc.getPage(n);
      try {
        const content = await page.getTextContent();
        const raw = [];
        for (const item of content.items ?? []) {
          const str = typeof item?.str === 'string' ? item.str : '';
          if (!str.trim()) continue;
          const t = item.transform ?? [];
          const size = Math.hypot(Number(t[2]) || 0, Number(t[3]) || 0) || Number(item.height) || 10;
          raw.push({
            str,
            x: Number(t[4]) || 0,
            y: Number(t[5]) || 0,
            width: Number(item.width) || 0,
            size,
            fontName: item.fontName,
          });
        }
        if (!raw.length) {
          linePages.push([]);
          continue;
        }
        const styles = await readFontStyles(page, content);
        const items = raw.map((it) => {
          const style = styles.get(it.fontName) ?? { bold: false, italic: false };
          return { ...it, bold: style.bold, italic: style.italic };
        });
        const lines = itemsToLines(items);
        if (lines.length) textPages += 1;
        linePages.push(lines);
      } finally {
        page.cleanup?.();
      }
    }
    return { pages, textPages, linePages };
  } finally {
    try {
      await loadingTask.destroy();
    } catch {
      // Sudah terlanjur gagal dimuat atau dibersihkan.
    }
  }
}

function downloadWord(bytes, filename) {
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return blob.size;
}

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
  setNotice('Membaca teks PDF…');
  els.filePanel.hidden = true;
  els.exportPanel.hidden = true;
  els.progress.hidden = true;
  els.progress.textContent = '';
  state.linePages = null;
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const result = await extractPdf(data);
    state.name = file.name || 'dokumen.pdf';
    state.pages = result.pages;
    state.textPages = result.textPages;
    state.linePages = result.linePages;

    els.fileName.textContent = state.name;
    els.fileName.title = state.name;
    let info = `${result.pages} halaman · ${formatSize(file.size)}`;
    info += result.textPages > 0 ? ` · ${result.textPages} halaman ada teks` : ' · tidak ada teks';
    els.fileInfo.textContent = info;
    els.filename.value = defaultWordBase(state.name);
    els.filePanel.hidden = false;

    if (result.textPages > 0) {
      els.exportPanel.hidden = false;
      const skipped = result.pages - result.textPages;
      setNotice(skipped > 0 ? `${skipped} halaman tanpa teks dilewati karena hanya berisi gambar atau kosong.` : '');
    } else {
      els.exportPanel.hidden = true;
      setNotice(
        'PDF ini tidak punya teks yang bisa diambil. Kemungkinan hasil scan atau foto, dan alat ini belum bisa OCR, jadi belum bisa diubah ke Word.',
      );
    }
  } catch (err) {
    state.linePages = null;
    els.filePanel.hidden = true;
    els.exportPanel.hidden = true;
    setNotice(loadErrorMessage(err), 'error');
  } finally {
    state.loading = false;
    syncDropzone();
  }
}

async function handleExport() {
  if (state.busy || state.loading || !state.linePages || !state.textPages) return;
  const outName = wordFilename(els.filename.value, state.name);
  setBusy(true);
  els.progress.hidden = false;
  els.progress.textContent = 'Menyusun dokumen Word…';
  setNotice('');
  try {
    // Beri browser satu giliran untuk melukis status sebelum menyusun XML.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const { blocks } = buildWordDocument(state.linePages);
    const bytes = buildDocx(blocks);
    const outSize = downloadWord(bytes, outName);
    els.progress.textContent = `Dokumen Word siap diunduh: ${outName} (${state.textPages} halaman, ${formatSize(outSize)}).`;
  } catch (err) {
    console.error(err);
    els.progress.hidden = true;
    setNotice('Gagal menyusun dokumen Word. Coba lagi atau pakai file lain.', 'error');
  } finally {
    setBusy(false);
  }
}

let started = false;

export function initWord() {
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
  els.btn.addEventListener('click', handleExport);
  els.filename.addEventListener('input', clearProgress);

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
