# Pilihan Kualitas Foto: Implementation Plan

**Goal:** Tambah pilihan **Kualitas foto: Asli | Pertajam** di panel ekspor, default Asli.

**Architecture:** Opsi baru dialirkan dari radio di panel ekspor ke state `enhance`, lalu ke `exportPdf`; `Pertajam` memaksa render ulang dengan kontras ringan + penajaman piksel halus.

**Tech Stack:** Vite, JS murni, Canvas 2D, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-enhance-option-design.md`

## Tasks

### Task 1: Penajaman piksel dan render
- [x] Tambah tes `sharpenPixels` di `tests/image.test.js` yang gagal dulu.
- [x] Implementasi `ENHANCE_CONTRAST`, `SHARPEN_AMOUNT`, `sharpenPixels` di `src/image.js`; `renderPage` menerapkan filter kontras + penajaman saat `enhance`.
- [x] Tambah `enhance` ke `exportPdf` di `src/pdf.js`; `originalJpeg` mengembalikan null saat `enhance`; kualitas 0,96 saat enhance.
- [x] `npm test` lulus.

### Task 2: UI dan wiring
- [x] Tambah fieldset **Kualitas foto** (`name="enhance-mode"`, `asli` checked) di `index.html`.
- [x] Update `src/main.js`: state `enhance`, kumpulkan `enhanceInputs`, disable saat sibuk, kirim ke `exportPdf`.
- [x] Update CSS grid panel ekspor untuk 6 item (5 field + tombol) di desktop/tablet/ponsel.

### Task 3: Verifikasi
- [x] `npm test` + `npm run build`.
- [x] Playwright: default Asli menyalin JPEG asli utuh; Pertajam merender ulang dan meningkatkan ketajaman; layout 320–1440 tanpa overflow; target ≥44 px; screenshot panel ekspor.
- [x] Update README; commit.
