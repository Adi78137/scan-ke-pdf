# Pilihan Kualitas Foto: Asli / Pertajam

Tanggal: 2026-12-29
Status: disetujui dan selesai

## Tujuan

Memberi pilihan bagi pengguna yang ingin hasil scan surat terlihat lebih tegas, tanpa menghilangkan jaminan bahwa foto asli bisa disalin utuh.

## Perilaku

- Panel ekspor mendapat field **Kualitas foto**: `Asli` (default) dan `Pertajam`.
- **Asli**: perilaku sekarang dipertahankan. JPEG berwarna disalin apa adanya (tanpa kompresi ulang, metadata GPS/kamera dibuang). Hitam-putih tetap grayscale + kontras 1.2 kualitas 0,95.
- **Pertajam**: semua halaman dirender ulang resolusi penuh, maksimal 4096 px, JPEG kualitas 0,96, dengan:
  - kontras ringan 1.06 (untuk warna; hitam-putih tetap 1.2),
  - penajaman halus *(unsharp mask)* kernel 5 titik, kekuatan 0.14 (pusat 1.56, tetangga -0.14).
  - Tidak ada koreksi warna otomatis, supaya cap/tanda tangan/kop tidak bergeser warna.
- Semua input (JPEG, PNG, WebP, EXIF miring) mengikuti aturan yang sama saat Pertajam aktif.

## Teknis

- `src/image.js`: konstanta `ENHANCE_CONTRAST = 1.06`, `SHARPEN_AMOUNT = 0.14`; fungsi murni `sharpenPixels(data, width, height, amount)` (diuji di Node); `renderPage(page, { bw, enhance, maxDim, quality })` menerapkan filter kontras dan penajaman bila `enhance`.
- `src/pdf.js`: `exportPdf(pages, { bw, enhance, margin, pageSize, onProgress })`; `originalJpeg` mengembalikan `null` jika `enhance` aktif sehingga `Pertajam` selalu memakai jalur render.
- `src/main.js`: state `enhance` (default `false`), input radio `enhance-mode` (`asli` / `tajam`), ikut dinonaktifkan saat sibuk, dikirim ke `exportPdf`.
- `index.html`: fieldset **Kualitas foto** di panel ekspor, `Asli` tercentang default.
- `src/style.css`: grid panel ekspor 4 kolom dua baris di desktop (tombol membentang 2 kolom), 2 kolom tablet, 1 kolom ponsel.

## Batasan

- Pilihan bisa diubah kapan saja sebelum ekspor; tidak mengubah thumbnail atau file asli di memori.
- Semua pemrosesan tetap lokal, tanpa CDN.

## Verifikasi

- Tes unit baru untuk `sharpenPixels` (area rata tidak berubah, piksel lebih terang menguat, lebih gelap melemah, tepi gambar tidak diubah).
- `npm test`, `npm run build`.
- Playwright: default Asli menghasilkan JPEG asli tersalin utuh; Pertajam menghasilkan gambar 4000 px dengan ukuran berbeda, tanpa error; cek layout panel ekspor 320–1440 px tanpa overflow dan target sentuh ≥44 px.
