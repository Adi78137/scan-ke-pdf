# Kecilkan ukuran foto ke batas unggahan

Tanggal: 2027-01-02
Status: selesai

## Tujuan

Pengguna punya foto besar (contoh: foto KTP 3 MB) yang harus diunggah ke situs dengan batas ukuran (contoh: maksimal 600 KB). Tab baru **Kecilkan Foto** mengecilkan foto itu di browser sampai ukurannya di bawah target, tanpa aplikasi atau server tambahan.

## Keputusan

- Tab baru `#foto` di header, terpisah dari **Scan ke PDF**, **Kompres PDF**, dan **PDF ke Word**. Alat lama tidak diubah.
- Satu foto per proses (JPG, PNG, WebP, atau HEIC; dukungan HEIC ditambahkan belakangan, lihat `2027-01-02-heic-support-design.md`), mengikuti pola **Kompres PDF** dan **PDF ke Word**.
- Target ukuran bebas diisi dalam KB: bawaan 600 KB, rentang 10–51.200 KB.
- 1 KB dihitung 1.000 byte. Dengan begitu target 600 KB berarti hasil ≤ 600.000 byte, aman baik situs memakai 1 KB = 1.000 byte maupun 1.024 byte.
- Hasil foto yang dikompres selalu JPEG dengan nama bawaan `<nama-asli>-kecil.jpg`. Nama file bisa diubah; karakter tidak sah dibersihkan dan nama kosong jatuh ke nama bawaan.
- Foto yang ukurannya sudah di bawah target diunduh apa adanya (byte asli, akhiran asli `.jpg`/`.png`/`.webp`) tanpa dikompres ulang. Akhiran di kolom nama mengikuti keputusan ini.
- Kalau target tidak bisa dicapai bahkan pada resolusi minimum, aplikasi menampilkan hasil terkecil dan tidak mengunduh file.

## Pendekatan

- Modul murni `src/foto.js` (diuji Vitest tanpa DOM):
  - `targetBytes(kb)` = `Math.floor(kb * 1000)`.
  - `parseTargetKb(value)` menerima angka 10–51.200; selain itu `null`.
  - `shrinkToTarget({ width, height, target, encode, minSide = 160 })`: pencarian bertahap memakai callback `encode(w, h, quality) -> { size, ... }`. Hasil mengembalikan `{ width, height, quality, size, fits, blob }`.
  - `defaultFotoBase`, `fotoFilename`, `fotoExtension` untuk nama file.
- `shrinkToTarget`:
  1. Encode di resolusi penuh, kualitas 0,82. Selama ukuran > target dan sisi terpanjang > 160 px, perkecil sisi terpanjang dengan faktor `min(0.9, sqrt(target / ukuran) * 0.97)` (maksimal 8 putaran), lalu encode lagi pada 0,82.
  2. Kalau sudah muat pada 0,82, coba naikkan kualitas ke 0,88 lalu 0,93 selama masih ≤ target.
  3. Kalau di sisi minimum masih > target, turunkan kualitas bertahap: 0,72; 0,62; 0,52; 0,42; 0,34; 0,26; 0,20. Berhenti di kualitas pertama yang muat; kalau tidak ada, kembalikan percobaan terkecil dengan `fits: false`.
- `src/foto-ui.js` (dimuat malas lewat `LOADERS.foto` di `src/main.js`):
  - `decodeImage` dari `src/image.js` dipakai untuk membaca dimensi (sudah menghormati rotasi EXIF) dan untuk menggambar ulang.
  - Encoder kanvas: latar putih dulu (agar PNG transparan tidak hitam), `drawImage(bitmap, 0, 0, w, h)`, `canvas.toBlob('image/jpeg', quality)`. Kanvas dipakai ulang untuk semua percobaan lalu dilepas.
  - Rotasi EXIF diterapkan ke piksel saat decode; menulis ulang lewat kanvas otomatis membuang metadata (GPS, kamera, tanggal).
  - Saat foto selesai, pesan live region menyebut nama file, ukuran asli → hasil, dan dimensi baru.
- `index.html`: tab keempat di nav, bagian `#tool-foto` (dropzone, kartu file, panel ekspor dengan nama file, target ukuran, tombol, progres, hint), ilustrasi hero foto.
- `src/style.css`: `@media (max-width: 520px)` menata empat tab menjadi nav 2 × 2 selebar layar; `@media (min-width: 521px) and (max-width: 600px)` menata empat tab satu baris sendiri; panel ekspor tablet memakai dua kolom untuk nama file dan target.

## Perilaku pengguna

- Membuka tab **Kecilkan Foto**, memilih/menarik satu foto, mengisi target (bawaan 600), lalu menekan **Kecilkan Foto**.
- Pesan setelah menambah file: `4000 × 3000 px · 3.0 MB`.
- Setelah berhasil: file terunduh otomatis, progres berbunyi misalnya `Foto siap diunduh: ktp-3mb-kecil.jpg (3.0 MB → 489 KB, 1715 × 1286 px).`
- Target tidak sah menampilkan pesan `Target ukuran harus antara 10 dan 51200 KB.` dan tidak memproses.
- File bukan foto ditolak dengan `File harus berupa foto JPG, PNG, WebP, atau HEIC.`; file foto rusak ditolak dengan pesan tidak bisa membaca.
- Foto HEIC diubah ke JPEG kualitas 0,95 saat dimuat; akhiran selalu `.jpg`, dan kalau JPEG hasil ubahan sudah di bawah target, file itu langsung diunduh tanpa dikompres ulang.
- Nama file diisi ulang dari nama foto baru dan progres direset saat foto baru dimuat; target ukuran yang sudah diisi tetap dipertahankan. Pindah tab tidak menghapus foto yang sudah dimuat.

## Batasan yang diketahui

- Satu foto per proses; belum ada kompres banyak foto sekaligus atau unduh ZIP.
- Tidak ada pilihan format output (selalu JPEG untuk foto yang dikompres), tidak ada crop/rotate manual, dan tidak ada pratinjau hasil sebelum diunduh.
- Kompresi bersifat lossy; target sangat kecil (misalnya 10 KB) menurunkan resolusi sampai 160 px sisi terpanjang dan kualitas 0,20 sehingga teks kecil bisa tidak terbaca.
- Foto yang sudah di bawah target tidak diubah, jadi metadata seperti lokasi tetap ada di file asli yang diunduh; metadata hanya hilang saat foto dikompres ulang.
- HEIC didukung lewat decoder `libheif` (WASM) di Web Worker; format lain yang tidak bisa didecode (misalnya AVIF) dan file rusak tetap ditolak.
- Nama file yang sudah ada akhiran gambar (misalnya `foto.png`) dibersihkan dulu sebelum akhiran hasil ditambahkan; nama yang isinya hanya tanda baca jatuh ke nama cadangan `<nama-asli>-kecil`.
- Target dihitung dari ukuran file yang dihasilkan browser (JPEG kanvas), bukan ukuran yang dibaca server tujuan.

## Verifikasi

- Unit `tests/foto.test.js` (12 tes): konversi KB, validasi target, nama file/akhiran, kualitas penuh 0,82, kenaikan ke 0,88/0,93, pengecilan proporsional 12 MP ke 600 KB, foto potret, penurunan kualitas di sisi minimum, tidak memperbesar foto kecil, target mustahil.
- `npm test`: 108 tes, 7 berkas lulus. `npm run build` berhasil.
- Browser (Playwright, Chrome):
  - Foto KTP sintetis 4000 × 3000 (3,0 MB) → 500.458 byte, 1715 × 1286 px, kualitas 0,82, ~1,6 detik; target 250 KB → 185.436 byte, 1107 × 830; target 10 KB → 9.221 byte, 221 × 166; foto 16,7 MB → 567.307 byte, 1533 × 1150.
  - PNG transparan 4,2 MB → 599.418 byte, 1900 × 1267, sudut transparan jadi putih; EXIF orientasi 6 (tampil 3000 × 4000) → 430.089 byte, 1194 × 1592 potret, tag EXIF 0.
  - Foto kecil di bawah target (JPG 334 KB dan PNG 1,9 KB) diunduh byte-identik dengan nama berakhiran asli; target 100 KB memaksa JPG kecil jadi 95.303 byte.
  - Validasi target tidak sah, file teks, file rusak, drag-and-drop, ganti nama (karakter tidak sah, nama kosong), dan pindah tab bekerja; tanpa error konsol dan hanya request ke origin sendiri.
  - Tata letak 320, 360, 390, 480, 520, 521, 768, 1024, 1280, 1440 px: tanpa overflow horizontal, empat tab terlihat utuh (2 × 2 di ≤ 520 px, satu baris sendiri di 521–600 px, satu baris dengan merek di ≥ 601 px), target sentuh ≥ 44 px.
  - Teks 200% di 320 dan 390 px tanpa overflow; semua animasi mati saat `prefers-reduced-motion: reduce`.
  - Regresi: **Scan ke PDF** menambah halaman, **Kompres PDF** menghasilkan `campuran-kompres.pdf` 420.355 byte, **PDF ke Word** menghasilkan `surat-2halaman.docx` 4.625 byte, halaman Scan tetap ada setelah pindah tab.
