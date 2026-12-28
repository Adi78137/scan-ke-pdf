# Kompres PDF Implementation Plan

**Goal:** Tambah alat **Kompres PDF** yang memperkecil foto di dalam PDF tanpa mengubah teks, huruf, link, atau ukuran halaman.

**Architecture:** Satu halaman dengan dua tampilan alat (`#scan`, `#kompres`). Logika murni di `src/compress.js`; logika browser + pdf-lib + DOM di `src/compress-ui.js`; routing tab di `src/main.js`. Tidak ada library baru.

**Tech Stack:** Vite, JS murni, pdf-lib, Canvas 2D, DecompressionStream, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-kompres-pdf-design.md`

## Tasks

### Task 1: Fungsi murni + tes
- [x] Tulis tes `tests/compress.test.js` untuk `targetCap`, `fitImageSize`, `defaultCompressBase`, `compressFilename`, `formatSize`, `unfilterPng`.
- [x] Implementasi `src/compress.js` (PRESETS, targetCap, fitImageSize, nama file, formatSize, unfilterPng).
- [x] `npm test` lulus.

### Task 2: Halaman dan gaya
- [x] `index.html`: brand `#scan`, nav dua tab (`data-tool-tab`), bungkus hero+main Scan dalam `#tool-scan`, tambah `#tool-kompres` (hero, dropzone, input, notice, kartu file, panel ekspor `is-simple`, progress, hint).
- [x] `src/style.css`: `.file-card` dan isinya, grid `.export-controls.is-simple` desktop, `.export .hint`, animasi masuk kartu file (no-preference).

### Task 3: Router dan logika kompres
- [x] `src/main.js`: import `initCompress`; router hash + tab + judul; guard drag-and-drop Scan hanya saat tab Scan tampil.
- [x] `src/compress-ui.js`: pilih/drop file, analisis (halaman, ukuran, jumlah gambar), pesan error, preset, nama file, progress, proses JPEG (DCTDecode) dan Flate (PNG predictor), ganti stream, unduh, pesan hasil.
- [x] `npm run build` sukses.

### Task 4: Verifikasi browser
- [x] Buat PDF uji: teks+2 foto JPEG, teks+gambar PNG/Flate, scan 1 gambar, teks semua, terenkripsi, rusak, bukan PDF.
- [x] Playwright: verifikasi hasil kompresi (teks tetap ada, ukuran turun, dimensi gambar, preset), semua kasus error, layout 320–1440, target ≥44 px, 200% teks, reduced motion, tanpa request eksternal/error console, tab + hash.
- [x] Regresi Scan ke PDF (unggah, putar, potong, ekspor).
- [x] Update README; commit.
