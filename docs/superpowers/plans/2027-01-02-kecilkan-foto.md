# Kecilkan Foto Implementation Plan

**Goal:** Foto besar (misalnya KTP 3 MB) bisa dikecilkan di browser sampai di bawah target ukuran yang diisi pengguna (bawaan 600 KB), lalu diunduh sebagai JPEG.

**Architecture:** Fungsi murni `targetBytes`, `parseTargetKb`, `shrinkToTarget`, dan helper nama file di `src/foto.js`; UI malas muat `src/foto-ui.js` memakai `decodeImage` dan encoder kanvas; tab baru `#foto` di `index.html` dan router `src/main.js`; penyesuaian nav empat tab di `src/style.css`.

**Tech Stack:** Vite, JS murni, Canvas 2D, Vitest, Playwright, Python PIL untuk memeriksa hasil unduhan.

**Spec:** `docs/superpowers/specs/2027-01-02-kecilkan-foto-design.md`

## Tasks

### Task 1: Logika murni + tes
- [x] `src/foto.js`: `MIN_TARGET_KB`/`MAX_TARGET_KB`/`DEFAULT_TARGET_KB`, `targetBytes` (1 KB = 1.000 byte), `parseTargetKb`, `shrinkToTarget`, `defaultFotoBase`, `fotoFilename`, `fotoExtension`.
- [x] `tests/foto.test.js`: 12 tes (target, nama file, kualitas penuh 0,82/0,88/0,93, pengecilan 12 MP ke 600 KB, potret, penurunan kualitas di sisi minimum, tidak upscale, target mustahil).
- [x] `npx vitest run tests/foto.test.js` lulus.

### Task 2: UI dan tab baru
- [x] `index.html`: tab keempat **Kecilkan Foto**, bagian `#tool-foto` (dropzone, kartu file, panel ekspor: nama file + akhiran dinamis, target ukuran, tombol, progres, hint), hero + ilustrasi.
- [x] `src/foto-ui.js`: muat file + validasi, encoder kanvas (latar putih, buang metadata), unduh hasil/asal, pesan progres, drag-and-drop, state loading/busy.
- [x] `src/main.js`: daftarkan `foto` di `TOOLS` dan `LOADERS`.
- [x] `src/style.css`: nav empat tab (2 × 2 di ≤ 520 px, satu baris sendiri di 521–600 px), panel ekspor tablet dua kolom untuk nama file dan target.
- [x] `package.json`: perbarui deskripsi.

### Task 3: Dokumentasi
- [x] `README.md`: ringkasan empat alat, bagian **Kecilkan Foto**, dan dua poin di **Yang perlu diketahui**.
- [x] Spec dan plan ini.

### Task 4: Verifikasi dan rilis
- [x] `npm test` (108 tes, 7 berkas) dan `npm run build`.
- [x] Playwright + PIL: KTP 3 MB → 500.458 byte (1715 × 1286); target 250 KB → 185.436 byte; target 10 KB → 9.221 byte; foto 16,7 MB → 567.307 byte; PNG transparan → 599.418 byte dengan sudut putih; EXIF orientasi 6 → 1194 × 1592 potret tanpa EXIF; foto kecil diunduh byte-identik dengan akhiran asli; nama kustom/karakter tidak sah/nama kosong; target tidak sah, file teks, file rusak, drag-and-drop, pindah tab.
- [x] Tata letak 320/360/390/480/520/521/601/640/700/760/768/800/1024/1280/1440 tanpa overflow dan target sentuh ≥ 44 px; teks 200% di 320/390/640/768/1024/1280 aman; kurangi gerakan mematikan animasi; tanpa error konsol, hanya origin sendiri; regresi Scan, Kompres PDF, dan PDF ke Word lulus.
- [x] Hentikan server pratinjau, commit, push ke `origin main`.
