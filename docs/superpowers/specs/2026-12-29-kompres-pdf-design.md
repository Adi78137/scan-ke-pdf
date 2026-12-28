# Kompres PDF: perkecil foto di dalam PDF tanpa mengubah teks

Tanggal: 2026-12-29
Status: selesai

## Tujuan

Menambah alat kedua **Kompres PDF** di situs Alat PDF supaya pengguna bisa mengecilkan ukuran file PDF sepenuhnya di browser. Teks, huruf, link, dan tata letak PDF tidak boleh berubah; yang dikompres hanya foto/gambar di dalam PDF.

## Kenapa bukan rasterisasi halaman

Rasterisasi (ubah tiap halaman jadi gambar lalu susun PDF baru) membuat teks digital hilang dan tidak bisa dipilih/dicari. Untuk PDF yang isinya teks dengan 1–2 foto, itu merusak dokumen. Pendekatan yang dipilih: ganti gambar XObject di dalam PDF dengan versi JPEG yang lebih kecil, biarkan struktur halaman, teks, font, dan content stream tetap utuh.

Pendekatan lain yang ditolak:
- Hanya kompres halaman ber-image dan salin halaman teks: PDF teks digital hampir tidak menyusut.
- Ghostscript WASM: ukuran belasan MB dan rawan untuk aplikasi lokal ringan ini.

## Perilaku pengguna

- Header punya dua tab: **Scan ke PDF** dan **Kompres PDF** dalam satu halaman (`#scan`, `#kompres`; tanpa hash = Scan). Pindah tab tidak menghapus halaman yang sudah dimuat di Scan.
- Halaman Scan ke PDF tidak diubah alurnya sama sekali. Satu-satunya perubahan di sisi Scan: handler drag-and-drop global hanya aktif saat tab Scan yang tampil.
- Kompres PDF:
  1. Tarik/pilih satu file PDF (atau ketuk di HP). File non-PDF ditolak dengan pesan.
  2. Tampil kartu file: nama, jumlah halaman, ukuran, dan jumlah foto yang bisa dikompres (plus jumlah gambar yang dilewati bila ada).
  3. Tersedia preset **Kualitas foto**:
     - **Hemat**: 120 DPI, JPEG kualitas 0,60
     - **Seimbang** (default): 150 DPI, JPEG kualitas 0,76
     - **Tajam**: 200 DPI, JPEG kualitas 0,86
  4. Nama file otomatis `<nama-asli>-kompres.pdf`, bisa diedit.
  5. Tombol **Kompres PDF** memproses gambar satu per satu dengan progress, lalu mengunduh otomatis dan menampilkan ukuran asli → hasil serta persentase hemat.
- Bila tidak ada foto yang bisa dikompres: panel ekspor disembunyikan dan muncul pesan terus terang (teks semua, atau gambar berformat khusus/transparan).
- Bila kompresi tidak menghasilkan file lebih kecil: tidak ada unduhan, pengguna diberi tahu apa adanya.
- Semua proses lokal; tidak ada upload, tidak ada CDN. Tidak ada library baru: cukup `pdf-lib` yang sudah dipakai.

## Aturan teknis

### Batas ukuran gambar
- Ukuran halaman terpanjang (inci) dikali DPI preset = batas sisi terpanjang gambar dalam piksel, dibulatkan, minimal 64 px dan maksimal 4096 px.
- Gambar tidak pernah diperbesar. Hanya diperkecil bila sisi terpanjangnya melebihi batas.
- Gambar tetap dirender ulang pada preset kualitas meski tidak diperkecil, asalkan hasil JPEG-nya lebih kecil dari stream asli.
- Bila JPEG hasil tidak lebih kecil dari stream asli, stream asli dipertahankan.
- Gambar kecil (sisi terpanjang < 128 px atau stream < 8 KB) dilewati.

### Jenis gambar yang ditangani
- **DCTDecode** (JPEG) 8-bit, ColorSpace `DeviceRGB` atau `DeviceGray`, tanpa `SMask`/`Mask`/`ImageMask`/`Decode`/`DecodeParms`.
  - Segmen APP1/EXIF dibuang dulu dengan `stripJpegExif` (fungsi murni) sebelum didekode, karena browser memutar piksel mengikuti EXIF sedangkan penampil PDF menampilkannya apa adanya. Bila dimensi bitmap tidak sama dengan Width/Height di PDF, gambar dilewati.
  - Digambar ke canvas seukuran target (latar putih, smoothing tinggi), lalu `toBlob('image/jpeg', quality)`.
- **FlateDecode** 8-bit, `DeviceRGB`/`DeviceGray`, tanpa mask/transparansi/Decode, Predictor 1, 2 (TIFF), atau 10–15 (PNG). Didekompresi dengan `DecompressionStream('deflate')`, lalu `unfilterPng` (fungsi murni) mengembalikan piksel mentah; dirangkai ke `ImageData` dan diproses seperti di atas.
- Gambar lain (JPEG 2000, JBIG2, CCITT, LZW, RunLength, IndexedColor, CMYK, 16-bit, ber-mask/SMask, filter ganda) dilewati dan dihitung sebagai "gambar dilewati". Stream gambar yang dirujuk sebagai `/SMask`/`/Mask` objek lain tidak pernah diubah.
- Stream pengganti: `PDFRawStream` baru lewat `context.assign(ref, ...)` dengan dict `Type /XObject`, `Subtype /Image`, `Width`, `Height`, `ColorSpace /DeviceRGB`, `BitsPerComponent 8`, `Filter /DCTDecode`; kunci `OC` lama disalin bila ada. Karena gambar PDF selalu dipetakan ke unit square oleh content stream, perubahan Width/Height tidak mengubah posisi atau ukuran tampilan gambar di halaman.

### PDF dan error
- `PDFDocument.load(bytes, { updateMetadata: false })` untuk membaca dan mengompres; file asli di memori dipakai ulang tiap kali kompres (tidak mengompres hasil kompres sebelumnya).
- PDF terenkripsi/berpassword: pesan "PDF ini terkunci password atau terenkripsi...".
- PDF rusak/bukan PDF: pesan "Tidak bisa membaca PDF ini...".
- PDF 0 halaman: dianggap tidak bisa dibaca.
- `doc.save()` dengan object stream bawaan pdf-lib.
- Stream gambar yang gagal didekode saat proses tidak menggagalkan seluruh kompresi; dihitung dilewati.
- PDF bertanda tangan digital: tanda tangan akan gugur bila file diubah; dicatat di README.

### Perhitungan
- Fungsi murni di `src/compress.js` (diuji Vitest): `PRESETS`, `targetCap`, `fitImageSize`, `defaultCompressBase`, `compressFilename`, `formatSize`, `stripJpegExif`, `unfilterPng`.
- Logika browser + DOM + pdf-lib di `src/compress-ui.js`, dipanggil dari `src/main.js`.
- Router hash di `src/main.js`: toggle `hidden` pada `#tool-scan` / `#tool-kompres`, tab aktif `is-active` + `aria-current="page"`, judul dokumen per alat.
- Kelas CSS baru memakai token editorial yang sudah ada: `.file-card`, `.export-controls.is-simple` (3 kolom desktop, mengikuti breakpoint yang ada untuk tablet/ponsel), `.tool-view` tanpa gaya khusus.

## Batasan yang diketahui
- PDF yang isinya teks semua tidak bisa dikecilkan tanpa mengubah teks menjadi gambar; aplikasi menjelaskan ini dan tidak mengunduh file.
- Gambar berformat khusus dan gambar transparan tidak dikompres (dibiarkan utuh).
- Rasterisasi teks tidak ditawarkan.

## Verifikasi
- Unit: `tests/compress.test.js` untuk rumus cap/preset, nama file, format ukuran, `stripJpegExif`, dan `unfilterPng` (None/Sub/Up/Average/Paeth, TIFF, data rusak).
- Hasil verifikasi: `npm test` 61 lulus; PDF uji teks+2 foto 2,6 MB ? 590 KB (Seimbang), 354 KB (Hemat), 1,2 MB (Tajam) dengan teks, halaman, dan orientasi utuh; PNG/Flate 2,6 MB ? 241 KB; scan 2 halaman 2,6 MB ? 548 KB; transparan dan SMask tanpa `/Decode` tidak tersentuh; layout 320?1440 dan teks 200% tanpa overflow.
- Browser (Playwright + file PDF uji buatan):
  - PDF teks digital + 2 foto JPEG: hasil lebih kecil, teks masih bisa diekstrak/dipilih, halaman dan ukurannya sama, dimensi gambar tertutup cap, preset Hemat < Seimbang < Tajam.
  - PDF scan (halaman = satu JPEG): hasil lebih kecil, halaman sama.
  - PDF dengan gambar PNG/Flate: gambar ikut dikompres dan isinya tetap tampil.
  - PDF teks semua: pesan terus terang, tombol/ekspor tidak muncul.
  - PDF terenkripsi, file rusak, file bukan PDF: pesan error yang jelas, tanpa crash.
  - Kompres ulang setelah ganti preset tetap berangkat dari file asli.
  - Layout 320/390/768/1280/1440 tanpa overflow, target sentuh ≥44 px, teks 200%, mode kurangi gerakan, tanpa request eksternal, tanpa error console.
  - Regresi Scan ke PDF: unggah, putar, potong, ekspor tetap jalan; drag-and-drop hanya aktif di tab yang tampil.
- `npm test` dan `npm run build`.
