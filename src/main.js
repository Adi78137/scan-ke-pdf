import './style.css';
import {
  createPage,
  defaultFilename,
  movePage,
  pdfFilename,
  removePage,
  rotatePage,
  setCrop,
} from './state.js';
import { decodeImage, renderPage } from './image.js';
import { isHeic } from './heic.js';
import { convertHeicToJpeg } from './heic-convert.js';
import { detectBitmapCrop } from './autocrop.js';
import { exportPdf, MARGIN_PT } from './pdf.js';
import { openCropDialog } from './crop.js';

const $ = (id) => document.getElementById(id);
const els = {
  dropzone: $('dropzone'),
  fileInput: $('file-input'),
  notice: $('notice'),
  workspace: $('workspace'),
  pageList: $('page-list'),
  pageCount: $('page-count'),
  clearAll: $('clear-all'),
  exportPanel: $('export-panel'),
  filename: $('filename'),
  exportBtn: $('export-btn'),
  progress: $('progress'),
};
const colorInputs = [...document.querySelectorAll('input[name="color-mode"]')];
const sizeInputs = [...document.querySelectorAll('input[name="size-mode"]')];
const marginInputs = [...document.querySelectorAll('input[name="margin-mode"]')];
const enhanceInputs = [...document.querySelectorAll('input[name="enhance-mode"]')];

const state = {
  pages: [],
  bw: false,
  enhance: false,
  size: 'photo',
  margin: false,
  busy: false,
  importing: false,
};
const thumbs = new Map(); // id -> { key, url }
const entered = new Set(); // kartu yang sudah pernah tampil, supaya animasi masuk tidak terulang saat render ulang
let nextId = 1;
let filenameTouched = false;

const ICONS = {
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  rotateLeft: '<path d="M3 4v6h6"/><path d="M3.5 15a9 9 0 1 0 2-9.3L3 10"/>',
  rotateRight: '<path d="M21 4v6h-6"/><path d="M20.5 15a9 9 0 1 1-2-9.3L21 10"/>',
  crop: '<path d="M6 1v15a2 2 0 0 0 2 2h15"/><path d="M1 6h15a2 2 0 0 1 2 2v15"/>',
  remove:
    '<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

const thumbKey = (page) =>
  `${page.rotation}|${page.crop ? [page.crop.x, page.crop.y, page.crop.w, page.crop.h].join(',') : ''}`;

function setNotice(text = '', kind = 'info') {
  els.notice.hidden = !text;
  els.notice.textContent = text;
  els.notice.classList.toggle('is-error', kind === 'error');
}

function pruneThumbs() {
  const ids = new Set(state.pages.map((p) => p.id));
  for (const [id, entry] of thumbs) {
    if (!ids.has(id)) {
      URL.revokeObjectURL(entry.url);
      thumbs.delete(id);
    }
  }
}

function setPages(next) {
  state.pages = next;
  pruneThumbs();
  render();
}

function makeBadge(text) {
  const b = document.createElement('span');
  b.className = 'badge';
  b.textContent = text;
  return b;
}

async function ensureThumb(page, img, holder) {
  const key = thumbKey(page);
  const cached = thumbs.get(page.id);
  if (cached && cached.key === key) {
    img.src = cached.url;
    holder.classList.remove('is-loading');
    return;
  }
  try {
    const blob = await renderPage(page, { maxDim: 320, quality: 0.8 });
    const current = state.pages.find((p) => p.id === page.id);
    if (!current || thumbKey(current) !== key) return;
    const url = URL.createObjectURL(blob);
    const prev = thumbs.get(page.id);
    if (prev) URL.revokeObjectURL(prev.url);
    thumbs.set(page.id, { key, url });
    if (img.isConnected) {
      img.src = url;
      holder.classList.remove('is-loading');
    }
  } catch {
    holder.classList.remove('is-loading');
    holder.classList.add('is-error');
  }
}

function buildCard(page, index) {
  const li = document.createElement('li');
  li.className = 'page-card';
  if (!entered.has(page.id)) {
    entered.add(page.id);
    li.classList.add('is-new');
  }
  li.dataset.id = page.id;
  li.draggable = true;

  const meta = document.createElement('div');
  meta.className = 'page-meta';
  const num = document.createElement('span');
  num.className = 'page-num';
  num.textContent = String(index + 1);
  meta.append(num);
  if (page.rotation) meta.append(makeBadge(`Putar ${page.rotation}°`));
  if (page.crop) meta.append(makeBadge('Dipotong'));

  const thumb = document.createElement('div');
  thumb.className = 'thumb is-loading';
  const img = document.createElement('img');
  img.alt = `Pratinjau halaman ${index + 1}`;
  img.draggable = false;
  thumb.append(img);

  const name = document.createElement('p');
  name.className = 'page-name';
  name.textContent = page.name;
  name.title = page.name;

  const actions = document.createElement('div');
  actions.className = 'page-actions';
  const defs = [
    ['rotate-left', 'rotateLeft', 'Putar ke kiri', 'Putar kiri'],
    ['rotate-right', 'rotateRight', 'Putar ke kanan', 'Putar kanan'],
    ['crop', 'crop', 'Potong', 'Potong'],
    ['left', 'left', 'Geser ke kiri', 'Geser kiri'],
    ['right', 'right', 'Geser ke kanan', 'Geser kanan'],
    ['remove', 'remove', 'Hapus halaman', 'Hapus'],
  ];
  for (const [action, iconName, label, short] of defs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `icon-btn${action === 'remove' ? ' danger' : ''}`;
    btn.dataset.action = action;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.innerHTML = `${icon(iconName)}<span class="icon-btn-label" aria-hidden="true">${short}</span>`;
    if (action === 'left' && index === 0) btn.disabled = true;
    if (action === 'right' && index === state.pages.length - 1) btn.disabled = true;
    actions.append(btn);
  }

  li.append(meta, thumb, name, actions);
  ensureThumb(page, img, thumb);
  return li;
}

function render() {
  const hasPages = state.pages.length > 0;
  els.workspace.hidden = !hasPages;
  els.exportPanel.hidden = !hasPages;
  els.pageCount.textContent = String(state.pages.length);
  els.clearAll.disabled = state.busy;
  els.pageList.replaceChildren(...state.pages.map((p, i) => buildCard(p, i)));
}

function cardById(id) {
  return [...els.pageList.children].find((el) => el.dataset.id === id) || null;
}

function focusCardAction(id, action) {
  const card = cardById(id);
  if (!card) {
    els.dropzone.focus();
    return;
  }
  const preferred = action ? card.querySelector(`button[data-action="${action}"]:not(:disabled)`) : null;
  const fallback = card.querySelector('button[data-action]:not(:disabled)') || card.querySelector('button[data-action]');
  (preferred || fallback || els.dropzone).focus();
}

async function addFiles(fileList) {
  const files = [...fileList];
  els.fileInput.value = '';
  if (!files.length || state.importing) return;
  state.importing = true;
  els.dropzone.classList.add('is-busy');
  setNotice(`Memeriksa ${files.length} foto…`);

  const added = [];
  const failed = [];
  let autoCropped = 0;
  for (const file of files) {
    let bmp;
    try {
      // HEIC dari iPhone diubah sekali ke JPEG di sini; seterusnya halaman diperlakukan seperti JPEG biasa.
      let pageFile = file;
      if (await isHeic(file)) {
        setNotice(`Mengubah HEIC ke JPEG (${added.length + failed.length + 1} dari ${files.length})…`);
        pageFile = await convertHeicToJpeg(file, 0.95);
      }
      bmp = await decodeImage(pageFile);
      const page = createPage(pageFile, `p${nextId++}`);
      let crop = null;
      try {
        crop = detectBitmapCrop(bmp);
      } catch {
        // Deteksi gagal bukan alasan menolak foto; biarkan utuh.
      }
      const [next] = setCrop([page], page.id, crop);
      if (next.crop) autoCropped += 1;
      added.push(next);
    } catch {
      failed.push(file.name || 'tanpa nama');
    } finally {
      bmp?.close();
    }
  }
  state.importing = false;
  els.dropzone.classList.remove('is-busy');

  if (added.length) {
    if (!state.pages.length && !filenameTouched) els.filename.value = defaultFilename(new Date());
    setPages([...state.pages, ...added]);
  }

  const addedText = autoCropped
    ? `${added.length} foto ditambahkan. ${autoCropped} dipotong otomatis.`
    : `${added.length} foto ditambahkan.`;
  if (failed.length && added.length) {
    setNotice(`${addedText} Tidak bisa dibaca: ${failed.join(', ')}.`, 'error');
  } else if (failed.length) {
    setNotice(`Tidak bisa membaca: ${failed.join(', ')}. Pakai JPG, PNG, WebP, atau HEIC.`, 'error');
  } else {
    setNotice(addedText);
  }
}

function clearAll() {
  if (state.busy) return;
  for (const entry of thumbs.values()) URL.revokeObjectURL(entry.url);
  thumbs.clear();
  state.pages = [];
  filenameTouched = false;
  els.filename.value = '';
  els.progress.hidden = true;
  els.progress.textContent = '';
  setNotice('');
  render();
  els.dropzone.focus();
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function setBusy(busy) {
  state.busy = busy;
  els.exportBtn.disabled = busy;
  els.clearAll.disabled = busy;
  els.filename.disabled = busy;
  for (const input of [...colorInputs, ...sizeInputs, ...marginInputs, ...enhanceInputs]) input.disabled = busy;
}

async function handleExport() {
  if (state.busy || !state.pages.length) return;
  const pages = state.pages;
  const bw = state.bw;
  const enhance = state.enhance;
  const margin = state.margin ? MARGIN_PT : 0;
  const pageSize = state.size;
  const filename = pdfFilename(els.filename.value, new Date());
  setBusy(true);
  els.exportBtn.textContent = 'Menyiapkan…';
  els.progress.hidden = false;
  els.progress.textContent = 'Menyiapkan halaman…';
  try {
    const bytes = await exportPdf(pages, {
      bw,
      enhance,
      margin,
      pageSize,
      onProgress: (i, n) => {
        els.progress.textContent = `Memproses halaman ${i} dari ${n}…`;
      },
    });
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    els.progress.textContent = `PDF siap diunduh: ${filename} (${formatSize(blob.size)}).`;
  } catch (err) {
    console.error(err);
    els.progress.textContent = 'Gagal membuat PDF. Coba kurangi jumlah foto atau muat ulang halaman.';
  } finally {
    setBusy(false);
    els.exportBtn.textContent = 'Jadikan PDF';
  }
}

// --- Tambah foto ---
els.dropzone.addEventListener('click', () => els.fileInput.click());
els.dropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    els.fileInput.click();
  }
});
els.fileInput.addEventListener('change', () => addFiles(els.fileInput.files));

const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e) || !toolActive('scan')) return;
  e.preventDefault();
  els.dropzone.classList.add('is-dragover');
});
window.addEventListener('dragleave', (e) => {
  if (e.relatedTarget === null) els.dropzone.classList.remove('is-dragover');
});
window.addEventListener('drop', (e) => {
  if (!hasFiles(e) || !toolActive('scan')) return;
  e.preventDefault();
  els.dropzone.classList.remove('is-dragover');
  addFiles(e.dataTransfer.files);
});

// --- Aksi per halaman ---
els.pageList.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn || state.busy) return;
  const card = btn.closest('.page-card');
  const id = card?.dataset.id;
  const index = state.pages.findIndex((p) => p.id === id);
  if (index < 0) return;
  const action = btn.dataset.action;

  if (action === 'rotate-left' || action === 'rotate-right') {
    setPages(rotatePage(state.pages, id, action === 'rotate-left' ? -90 : 90));
    focusCardAction(id, action);
  } else if (action === 'left' || action === 'right') {
    const to = action === 'left' ? index - 1 : index + 1;
    setPages(movePage(state.pages, index, to));
    focusCardAction(id, action);
  } else if (action === 'remove') {
    setPages(removePage(state.pages, id));
    const neighbor = els.pageList.children[Math.min(index, state.pages.length - 1)];
    (neighbor?.querySelector('button[data-action]:not(:disabled)') || els.dropzone).focus();
  } else if (action === 'crop') {
    const result = await openCropDialog(state.pages[index]);
    if (result === undefined) return;
    if (!state.pages.some((p) => p.id === id)) return;
    setPages(setCrop(state.pages, id, result));
    focusCardAction(id, 'crop');
  }
});

// --- Urutkan dengan seret ---
let dragId = null;
let dropTarget = null; // { id, after }

function clearDropMarks() {
  for (const el of els.pageList.querySelectorAll('.drop-before, .drop-after')) {
    el.classList.remove('drop-before', 'drop-after');
  }
}

els.pageList.addEventListener('dragstart', (e) => {
  const card = e.target.closest?.('.page-card');
  if (!card || state.busy) return;
  dragId = card.dataset.id;
  dropTarget = null;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragId);
  requestAnimationFrame(() => card.classList.add('dragging'));
});

els.pageList.addEventListener('dragover', (e) => {
  if (!dragId) return;
  const card = e.target.closest?.('.page-card');
  if (!card) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  clearDropMarks();
  if (card.dataset.id === dragId) {
    dropTarget = null;
    return;
  }
  const rect = card.getBoundingClientRect();
  // Di layar sempit kartu tersusun ke bawah, jadi arah seret mengikuti sumbu Y.
  const after = window.matchMedia('(max-width: 600px)').matches
    ? e.clientY > rect.top + rect.height / 2
    : e.clientX > rect.left + rect.width / 2;
  card.classList.add(after ? 'drop-after' : 'drop-before');
  dropTarget = { id: card.dataset.id, after };
});

els.pageList.addEventListener('drop', (e) => {
  if (!dragId) return;
  e.preventDefault();
  const from = state.pages.findIndex((p) => p.id === dragId);
  const target = dropTarget;
  dragId = null;
  dropTarget = null;
  if (from < 0 || !target) {
    clearDropMarks();
    return;
  }
  const targetIndex = state.pages.findIndex((p) => p.id === target.id);
  if (targetIndex < 0) return;
  let to = target.after ? targetIndex + 1 : targetIndex;
  if (from < to) to -= 1;
  if (to !== from) setPages(movePage(state.pages, from, to));
});

els.pageList.addEventListener('dragend', () => {
  dragId = null;
  dropTarget = null;
  clearDropMarks();
  els.pageList.querySelector('.dragging')?.classList.remove('dragging');
});

// --- Panel ekspor ---
els.clearAll.addEventListener('click', clearAll);
els.exportBtn.addEventListener('click', handleExport);
els.filename.addEventListener('input', () => {
  filenameTouched = true;
});
for (const input of colorInputs) {
  input.addEventListener('change', () => {
    state.bw = input.value === 'bw';
  });
}
for (const input of sizeInputs) {
  input.addEventListener('change', () => {
    state.size = input.value === 'a4' ? 'a4' : 'photo';
  });
}
for (const input of marginInputs) {
  input.addEventListener('change', () => {
    state.margin = input.value === 'margin';
  });
}
for (const input of enhanceInputs) {
  input.addEventListener('change', () => {
    state.enhance = input.value === 'tajam';
  });
}

window.addEventListener('beforeunload', (e) => {
  if (!state.pages.length) return;
  e.preventDefault();
  e.returnValue = '';
});

// --- Tab alat: #scan / #kompres / #word / #foto ---
const TOOLS = {
  scan: { view: $('tool-scan'), title: 'Scan ke PDF, lokal di browsermu' },
  kompres: { view: $('tool-kompres'), title: 'Kompres PDF, lokal di browsermu' },
  word: { view: $('tool-word'), title: 'PDF ke Word, lokal di browsermu' },
  foto: { view: $('tool-foto'), title: 'Kecilkan Foto, lokal di browsermu' },
};
const LOADERS = {
  kompres: async () => (await import('./compress-ui.js')).initCompress(),
  word: async () => (await import('./word-ui.js')).initWord(),
  foto: async () => (await import('./foto-ui.js')).initFoto(),
};
const loaded = {};
const tabs = [...document.querySelectorAll('[data-tool-tab]')];

function currentTool() {
  const hash = location.hash.slice(1);
  return Object.hasOwn(TOOLS, hash) ? hash : 'scan';
}

function toolActive(name) {
  return !TOOLS[name].view.hidden;
}

async function showTool() {
  const name = currentTool();
  for (const [key, tool] of Object.entries(TOOLS)) tool.view.hidden = key !== name;
  for (const tab of tabs) {
    const active = tab.dataset.toolTab === name;
    tab.classList.toggle('is-active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  document.title = TOOLS[name].title;
  const load = LOADERS[name];
  if (load && !loaded[name]) {
    loaded[name] = true;
    try {
      await load();
    } catch (err) {
      loaded[name] = false;
      console.error(err);
    }
  }
}

window.addEventListener('hashchange', showTool);
render();
showTool();
