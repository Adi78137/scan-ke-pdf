import { MIN_CROP } from './state.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v) => clamp(v, 0, 1);
const round4 = (v) => Math.round(v * 10000) / 10000;

function clampRect(r) {
  const w = clamp(r.w, 0, 1);
  const h = clamp(r.h, 0, 1);
  return { x: clamp(r.x, 0, 1 - w), y: clamp(r.y, 0, 1 - h), w, h };
}

// Sudut yang berlawanan tetap di tempat; sudut yang diseret tidak boleh melewati batas minimum.
function resizeRect(orig, corner, px, py) {
  let x1 = orig.x;
  let y1 = orig.y;
  let x2 = orig.x + orig.w;
  let y2 = orig.y + orig.h;
  if (corner.includes('w')) x1 = clamp(px, 0, x2 - MIN_CROP);
  else x2 = clamp(px, x1 + MIN_CROP, 1);
  if (corner.includes('n')) y1 = clamp(py, 0, y2 - MIN_CROP);
  else y2 = clamp(py, y1 + MIN_CROP, 1);
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

const isFull = (r) => r.x <= 0.0005 && r.y <= 0.0005 && r.w >= 0.999 && r.h >= 0.999;

// Mengembalikan crop {x,y,w,h}, null untuk "tanpa potong", atau undefined kalau dibatalkan.
export function openCropDialog(page) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'crop-dialog';
    dialog.setAttribute('aria-label', 'Potong halaman');
    dialog.innerHTML = `
      <div class="crop-form">
        <h2>Potong halaman</h2>
        <p class="crop-hint">Seret di area foto untuk membuat pilihan baru, geser kotaknya, atau tarik bulatan sudut untuk mengubah ukuran.</p>
        <div class="crop-stage">
          <img alt="Pratinjau halaman yang akan dipotong" draggable="false" />
          <div class="crop-box">
            <span class="crop-handle" data-corner="nw"></span>
            <span class="crop-handle" data-corner="ne"></span>
            <span class="crop-handle" data-corner="sw"></span>
            <span class="crop-handle" data-corner="se"></span>
          </div>
        </div>
        <div class="crop-actions">
          <button type="button" class="btn-ghost" data-act="reset">Pakai seluruh foto</button>
          <span class="spacer"></span>
          <button type="button" class="btn-ghost" data-act="cancel">Batal</button>
          <button type="button" class="btn-primary" data-act="apply">Terapkan</button>
        </div>
      </div>`;

    const stage = dialog.querySelector('.crop-stage');
    const box = dialog.querySelector('.crop-box');
    const img = dialog.querySelector('img');
    const url = URL.createObjectURL(page.file);
    img.src = url;

    let rect = page.crop ? { ...page.crop } : { x: 0, y: 0, w: 1, h: 1 };
    let drag = null;
    let settled = false;

    const paint = () => {
      box.style.left = `${rect.x * 100}%`;
      box.style.top = `${rect.y * 100}%`;
      box.style.width = `${rect.w * 100}%`;
      box.style.height = `${rect.h * 100}%`;
      box.classList.toggle('is-full', isFull(rect));
    };

    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
      if (dialog.open) dialog.close();
      else {
        URL.revokeObjectURL(url);
        dialog.remove();
      }
    };

    dialog.addEventListener('close', () => {
      if (!settled) {
        settled = true;
        resolve(undefined);
      }
      URL.revokeObjectURL(url);
      dialog.remove();
    });

    const point = (e) => {
      const r = stage.getBoundingClientRect();
      return {
        x: r.width ? clamp01((e.clientX - r.left) / r.width) : 0,
        y: r.height ? clamp01((e.clientY - r.top) / r.height) : 0,
      };
    };

    stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const p = point(e);
      const handle = e.target.closest('.crop-handle');
      if (handle) {
        drag = { mode: 'resize', corner: handle.dataset.corner, orig: { ...rect } };
      } else if (e.target.closest('.crop-box') && !isFull(rect)) {
        // Kotak penuh tidak bisa digeser, jadi seretan pertama selalu membuat pilihan baru.
        drag = { mode: 'move', start: p, orig: { ...rect } };
      } else {
        drag = { mode: 'new', start: p, orig: { ...rect } };
        rect = { x: p.x, y: p.y, w: 0, h: 0 };
        paint();
      }
      stage.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });

    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = point(e);
      if (drag.mode === 'move') {
        rect = clampRect({
          ...drag.orig,
          x: drag.orig.x + (p.x - drag.start.x),
          y: drag.orig.y + (p.y - drag.start.y),
        });
      } else if (drag.mode === 'resize') {
        rect = resizeRect(drag.orig, drag.corner, p.x, p.y);
      } else {
        const x = Math.min(drag.start.x, p.x);
        const y = Math.min(drag.start.y, p.y);
        rect = { x, y, w: Math.abs(p.x - drag.start.x), h: Math.abs(p.y - drag.start.y) };
      }
      paint();
    });

    const endDrag = (e) => {
      if (!drag) return;
      // Seretan yang terlalu kecil dianggap klik biasa, bukan pilihan baru.
      if (drag.mode === 'new' && (rect.w < MIN_CROP || rect.h < MIN_CROP)) rect = drag.orig;
      else rect = clampRect(rect);
      paint();
      drag = null;
      if (e.pointerId !== undefined && stage.hasPointerCapture?.(e.pointerId)) {
        stage.releasePointerCapture(e.pointerId);
      }
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    dialog.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'reset') {
        rect = { x: 0, y: 0, w: 1, h: 1 };
        paint();
      } else if (act === 'cancel') {
        finish(undefined);
      } else if (act === 'apply') {
        finish(
          isFull(rect)
            ? null
            : {
                x: round4(clamp(rect.x, 0, 1)),
                y: round4(clamp(rect.y, 0, 1)),
                w: round4(clamp(rect.w, MIN_CROP, 1)),
                h: round4(clamp(rect.h, MIN_CROP, 1)),
              },
        );
      }
    });

    document.body.append(dialog);
    paint();
    dialog.showModal();
  });
}
