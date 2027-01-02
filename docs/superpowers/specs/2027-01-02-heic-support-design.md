# Dukungan foto HEIC/HEIF di Scan ke PDF dan Kecilkan Foto

Tanggal: 2027-01-02
Status: selesai

## Tujuan

Teman pengguna memakai iPhone yang fotonya tersimpan sebagai HEIC/HEIF, bukan JPG. Sebelumnya file HEIC ditolak dengan pesan "tidak bisa dibaca". Supaya web ini bisa dipakai teman tersebut, **Scan ke PDF** dan **Kecilkan Foto** perlu menerima HEIC dan mengubahnya ke JPEG seluruhnya di browser, tanpa server dan tanpa mengirim foto ke internet.

## Keputusan

- Deteksi HEIC/HEIF dari isi file (kotak `ftyp` di offset 4, merek utama `mif1`, `msf1`, `heic`, `heix`, `hevc`, `hevx`, `heim`, `heis`, `hevm`, `hevs`), bukan dari ekstensi. JPEG yang diberi nama `.heic` tetap diperlakukan sebagai JPEG.
- Decoder: `libheif-js@1.23.7` (bundle WASM, lisensi LGPL-3.0), khususnya `libheif-wasm/libheif-bundle.mjs`. Decoder berjalan di Web Worker yang dibuat lewat `?worker` Vite, jadi UI tidak membeku dan decoder hanya diunduh saat file HEIC pertama kali muncul (chunk terpisah ~2,03 MB, ~716 KB gzip; halaman biasa tidak memuatnya).
- Pemilihan decoder: `heic-to@1.6.7` (build `heic-to/csp`, asm.js) sempat dicoba dan berfungsi, tetapi foto 12 MP butuh ~10,6 detik pada pemuatan pertama. `libheif-js` dengan WASM asli butuh ~2,6 detik muat + ~1,7 detik proses untuk 12 MP pada mesin uji yang sama. `libheif-js` juga menghormati rotasi yang tersimpan di file HEIC.
- CSP di `index.html`: tambah `script-src 'self' 'wasm-unsafe-eval'` (untuk WASM lokal) dan `worker-src 'self'` (untuk worker). Tidak ada `'unsafe-eval'`, `'unsafe-inline'` untuk script, atau origin luar.
- Konversi ke JPEG: piksel RGBA dari libheif digambar di kanvas berlatar putih (bagian transparan jadi putih), lalu `canvas.toBlob('image/jpeg', 0.95)`. Hasilnya `File` baru bernama `.jpg`; metadata asli tidak ikut.

## Pendekatan

- `src/heic.js` (murni, diuji Vitest):
  - `isHeicBytes(bytes)` memeriksa 12 byte pertama.
  - `isHeic(file)` membaca potongan awal file; gagal baca dianggap bukan HEIC.
  - `jpegName(name)` mengganti `.heic`/`.heif` dengan `.jpg`, menambah `.jpg` untuk nama lain, dan memakai `foto.jpg` untuk nama kosong.
- `src/heic-worker.js`: memuat `libheif-js`, mendekode buffer, memilih gambar utama (`is_primary()`), mengisi alpha 255, memanggil `image.display`, lalu mengirim `ImageBitmap` (transfer) ke thread utama. Error dikirim balik sebagai pesan; resource libheif dibebaskan di `finally`.
- `src/heic-convert.js`: satu worker bersama dengan antrean `id`; `onerror` mengosongkan antrean dan worker dibuat ulang pada panggilan berikutnya. `convertHeicToJpeg(file, quality = 0.95)` menggambar bitmap ke kanvas putih, mengubahnya jadi JPEG, menutup bitmap, dan mengosongkan kanvas.
- **Scan ke PDF** (`src/main.js` `addFiles`): kalau `isHeic(file)`, tampilkan notifikasi `Mengubah HEIC ke JPEG (i dari n)…`, ubah ke JPEG, lalu pakai file JPEG itu untuk `decodeImage`, potong otomatis, thumbnail, dan ekspor. Nama halaman memakai nama `.jpg`. Foto campuran HEIC + JPG diproses berurutan; HEIC rusak masuk daftar gagal tanpa menghentikan file lain. Input menerima `.heic,.heif,image/heic,image/heif`.
- **Kecilkan Foto** (`src/foto-ui.js`): `state.jpeg` menyimpan JPEG hasil ubahan HEIC (null untuk foto biasa). `state.file` tetap file HEIC asli untuk nama dan ukuran yang ditampilkan. `syncSuffix` memaksa `.jpg` untuk HEIC. Saat diproses: kalau JPEG hasil ubahan sudah ≤ target, JPEG itu langsung diunduh; kalau belum, `shrinkToTarget` memakai JPEG hasil ubahan sebagai sumber dan pesan progres menyebut `HEIC ke JPEG`. Pesan sukses/gagal dan teks dropzone/hint/panel ekspor menyebut HEIC.
- `src/foto.js`: `IMAGE_EXT` menerima `.heic`/`.heif` supaya nama bawaan `IMG_0042.HEIC` jadi `IMG_0042-kecil`.
- Tidak ada perubahan pada **Kompres PDF** dan **PDF ke Word**.

## Batasan yang diketahui

- Hanya Scan ke PDF dan Kecilkan Foto yang menerima HEIC; Kompres PDF dan PDF ke Word memang tidak menerima foto.
- AVIF dan format lain di luar daftar merek di atas tidak dikenali sebagai HEIC dan tetap ditolak.
- Pemuatan pertama decoder menambah ~1–3 detik; decode 12 MP sekitar 2–4 detik di komputer uji. HEIC 24–48 MP bisa lambat dan berat di memori HP kelas bawah.
- Decoder adalah paket pihak ketiga berlisensi LGPL-3.0 (`libheif-js`), dibundel lokal ke dalam build; tidak ada permintaan jaringan ke luar origin.
- Foto HEIC selalu menjadi JPEG kualitas 0,95 (dan bisa dikompres ulang oleh Kecilkan Foto); tidak ada opsi mempertahankan HEIC.

## Verifikasi

- Unit `tests/heic.test.js` (5 tes): pengenalan merek HEIC/HEIF, penolakan JPEG/PNG/WebP/AVIF/data pendek, `ftyp` yang tidak di offset 4, penamaan `.jpg`. `tests/foto.test.js` ditambah kasus nama file HEIC.
- `npm test`: 113 tes, 8 berkas lulus. `npm run build` berhasil (hanya peringatan ukuran chunk `heic-worker` > 500 kB).
- Browser (Playwright, Chrome, build produksi):
  - Decoder tidak diunduh untuk JPG dan untuk halaman tanpa HEIC; diunduh sekali saat HEIC pertama.
  - Kecilkan Foto: `ktp-12mp.heic` (4000 × 3000, 10,5 MB) → target 600 KB menghasilkan 575.690 byte (1548 × 1161); target 51.200 KB menghasilkan JPEG penuh 7,8 MB (4000 × 3000); target 10 KB → 9.797 byte; `kecil.heic` 618 KB → 474.722 byte; HEIC transparan 2400 × 1600 → 503.757 byte dengan sudut putih; `libheif-example.heic` → 569.916 byte; HEIC rusak ditolak tanpa crash.
  - Scan ke PDF: tiga file campuran (`kecil.heic`, `ktp-12mp.heic`, JPG) jadi 3 halaman bernama `.jpg`, 2 dipotong otomatis, PDF 8,0 MB terunduh; campuran file rusak dan teks memberi notifikasi sebagian gagal; hanya file rusak memberi pesan gagal tanpa halaman.
  - Tata letak 320–1440 px dengan salinan baru tanpa overflow, empat tab utuh, target sentuh ≥ 44 px; tanpa error konsol; hanya request ke origin sendiri.
  - Regresi Kecilkan Foto (JPG/PNG/EXIF/target/200% zoom/kurangi gerakan), Scan, Kompres PDF, dan PDF ke Word lulus.
