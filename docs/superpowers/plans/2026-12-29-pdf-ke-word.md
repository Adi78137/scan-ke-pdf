# PDF ke Word Implementation Plan

**Goal:** Tambah alat **PDF ke Word** yang mengubah teks PDF menjadi dokumen `.docx` bisa diedit, sepenuhnya di browser.

**Architecture:** Tiga tab dalam satu halaman (`#scan`, `#kompres`, `#word`). Modul murni `src/word.js` (baris, paragraf, XML, ZIP) diuji Vitest; `src/word-ui.js` memakai `pdfjs-dist` (lazy) untuk ekstraksi teks dan UI; `src/main.js` jadi router tab dengan pemuatan malas per alat.

**Tech Stack:** Vite, JS murni, pdfjs-dist, OOXML minimal, Vitest, Playwright, python-docx untuk verifikasi.

**Spec:** `docs/superpowers/specs/2026-12-29-pdf-ke-word-design.md`

## Tasks

### Task 1: Modul murni + tes
- [x] Tambah `pdfjs-dist` ke dependensi.
- [x] `src/word.js`: `defaultWordBase`, `wordFilename`, `itemsToLines`, `buildWordDocument`, `buildDocumentXml`, `buildStylesXml`, `buildDocx`, `crc32`.
- [x] `tests/word.test.js`: nama file, baris, paragraf/judul, run, escape XML, ZIP.
- [x] `npm test` lulus.

### Task 2: Halaman dan gaya
- [x] `index.html`: tab ketiga `#word`, `#tool-word` (hero bergambar ilustrasi, dropzone, input, notice, kartu file, panel ekspor `is-pair` dengan nama file + tombol, progress, hint).
- [x] `src/style.css`: grid `.export-controls.is-pair` desktop/tablet/ponsel; pastikan nav 3 tab muat di 320 px.
- [x] `src/main.js`: router hash untuk tiga alat dengan pemuatan malas modul per alat; guard drag-and-drop per tab.

### Task 3: UI PDF ke Word
- [x] `src/word-ui.js`: pilih/drop file, muat pdf.js + worker lokal (`isEvalSupported: false`), ekstrak teks per halaman, kartu file, pesan scan/error, progres, unduh `.docx`, pesan hasil, bersihkan dokumen pdf.js saat ganti file.
- [x] `npm run build` sukses, worker & chunk pdf.js jadi aset sendiri.

### Task 4: Verifikasi
- [x] Buat PDF uji: surat berjudul + tebal/miring + 2 halaman, halaman gambar semua, campuran teks + gambar, terkunci password, rusak, bukan PDF.
- [x] Playwright: alur utama, semua kasus, tab switching, drag-drop guard, layout 320–1440, target ≥ 44 px, teks 200%, reduced motion, tanpa request eksternal/error console, regresi Scan & Kompres.
- [x] Verifikasi `.docx` dengan python-docx: struktur, heading, tebal/miring, ukuran, page break.
- [x] Update README; commit dan push.
