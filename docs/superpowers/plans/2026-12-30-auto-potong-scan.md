# Potong Pinggiran Otomatis Scan ke PDF Implementation Plan

**Goal:** Foto yang ditambahkan ke **Scan ke PDF** otomatis dipotong ke area kertas bila yakin; kalau ragu, foto dibiarkan utuh.

**Architecture:** Fungsi murni `detectPaperCrop` di `src/autocrop.js` (skor kertas netral-terang, ambang Otsu, cincin full-bleed, komponen terhubung, pertumbuhan bayangan, cek bentuk segi empat). Pembungkus canvas `detectBitmapCrop` memakai bitmap hasil `decodeImage`. `src/main.js` memanggilnya di `addFiles` sebelum `bmp.close()` dan memasang hasil lewat `setCrop`.

**Tech Stack:** Vite, JS murni, Canvas 2D, Vitest, Playwright, Python PIL/numpy + PyMuPDF untuk verifikasi.

**Spec:** `docs/superpowers/specs/2026-12-30-auto-potong-scan-design.md`

## Tasks

### Task 1: Detektor murni + tes
- [x] Prototipe di folder sementara: 12 foto nyata + 16 sintetis (meja kayu, kain, karpet, bayangan, miring 8°/25°, dua kertas, piring, jendela terang, full-bleed, putih di atas putih, kertas mungil).
- [x] `src/autocrop.js`: `detectPaperCrop`, `bitmapPixels`, `detectBitmapCrop`.
- [x] `tests/autocrop.test.js`: 14 tes skenario.
- [x] `npx vitest run tests/autocrop.test.js` lulus.

### Task 2: Sambungkan ke Scan ke PDF
- [x] `src/main.js`: impor `detectBitmapCrop`; di `addFiles` deteksi memakai bitmap yang sama, error deteksi diabaikan, pasang crop lewat `setCrop`, hitung jumlah yang dipotong otomatis, dan sebutkan di pesan setelah menambah.
- [x] `index.html`: lede dan hint menyebut potong otomatis dan cara mengembalikan foto utuh.

### Task 3: Dokumentasi
- [x] `README.md`: cara pakai Scan ke PDF dan bagian "Yang perlu diketahui" (hanya Scan, ragu = utuh, tanpa koreksi perspektif, reset lewat Potong / Pakai seluruh foto, batasan bingkai gelap dan benda terang).
- [x] Spec dan plan ini.

### Task 4: Verifikasi dan rilis
- [x] `npm test` (96 tes, 6 berkas) dan `npm run build`.
- [x] Playwright dengan foto meja+surat sintetis: label **Dipotong**, pratinjau dan ukuran halaman PDF sesuai potongan (campur.pdf: 581×938 vs kotak deteksi 581×938; PyMuPDF), **Pakai seluruh foto** mengembalikan halaman ke 900×1200, rotasi (938×581), A4+margin+hitam-putih+Pertajam (841.9×595.3) tetap jalan; foto ber-EXIF orientasi 6 menghasilkan potongan dan halaman 581×938 yang sama.
- [x] Foto full-bleed lama (`surat-1.jpg`) dan dua kertas tetap utuh tanpa label; foto nyata kertas kosong di meja kayu (sampel Openverse) ikut terpotong.
- [x] Tata letak 320/390/768/1280/1440 tanpa overflow horizontal, target sentuh ≥ 44 px, hint muat; teks 200% di 320/390 dan kurangi gerakan aman; tanpa error konsol, tanpa request eksternal; regresi Kompres PDF dan PDF ke Word lulus.
- [x] Hentikan server pratinjau, commit, push ke `origin main`.
