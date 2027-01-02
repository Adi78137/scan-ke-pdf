# Dukungan HEIC Implementation Plan

**Goal:** Foto HEIC/HEIF dari iPhone bisa dipakai di **Scan ke PDF** dan **Kecilkan Foto**; file diubah ke JPEG di browser memakai libheif (WASM) di Web Worker, tanpa server dan tanpa CDN.

**Architecture:** `src/heic.js` (deteksi + penamaan, murni), `src/heic-worker.js` (decode libheif), `src/heic-convert.js` (worker + kanvas ke JPEG), integrasi di `src/main.js` dan `src/foto-ui.js`, CSP di `index.html`.

**Tech Stack:** Vite, JS murni, Web Worker, WASM (`libheif-js`), Canvas 2D, Vitest, Playwright, Python PIL + `pillow_heif` + PyMuPDF untuk memeriksa hasil.

**Spec:** `docs/superpowers/specs/2027-01-02-heic-support-design.md`

## Tasks

### Task 1: Modul HEIC + tes
- [x] `src/heic.js`: `isHeicBytes`, `isHeic`, `jpegName`.
- [x] `tests/heic.test.js`: 5 tes; `tests/foto.test.js` ditambah kasus nama file HEIC.
- [x] Coba `heic-to@1.6.7` vs `libheif-js@1.23.7`; pilih `libheif-js` (WASM, ~6× lebih cepat untuk 12 MP).
- [x] `npm install libheif-js@1.23.7 --save-exact`.
- [x] `src/heic-worker.js` dan `src/heic-convert.js`.

### Task 2: Integrasi Scan ke PDF
- [x] `src/main.js`: konversi di `addFiles` sebelum `decodeImage`, notifikasi progres, pesan gagal menyebut HEIC.
- [x] `index.html`: `accept` scan menerima HEIC/HEIF, salinan dropzone, CSP `script-src 'self' 'wasm-unsafe-eval'` dan `worker-src 'self'`, meta description.

### Task 3: Integrasi Kecilkan Foto
- [x] `src/foto-ui.js`: `state.jpeg`, konversi saat `loadFile`, akhiran `.jpg`, unduh langsung bila hasil ubahan ≤ target, pesan progres dan pesan gagal menyebut HEIC, `accept` dan salinan panel ekspor/hint/dropzone.
- [x] `src/foto.js`: `IMAGE_EXT` menerima `.heic`/`.heif`.
- [x] `README.md`: ringkasan, bagian Scan dan Kecilkan Foto, poin HEIC di **Yang perlu diketahui**.

### Task 4: Verifikasi dan rilis
- [x] `npm test` (113 tes, 8 berkas) dan `npm run build`.
- [x] Playwright + PIL/pillow_heif/PyMuPDF: semua kasus HEIC di Kecilkan Foto dan Scan ke PDF, decoder malas muat, tanpa error konsol, hanya origin sendiri.
- [x] Tata letak 320–1440 px dengan salinan baru, target sentuh ≥ 44 px, tanpa overflow; regresi Kecilkan Foto, Scan, Kompres PDF, dan PDF ke Word lulus.
- [x] Perbarui spec Kecilkan Foto, tulis spec + plan ini.
- [x] Hentikan server pratinjau, commit, push ke `origin main`.
