# PDF ke Word: teks PDF jadi dokumen Word yang bisa diedit

Tanggal: 2026-12-29
Status: selesai

## Tujuan

Menambah alat ketiga **PDF ke Word** di situs Alat PDF supaya pengguna bisa mengubah PDF berteks menjadi dokumen `.docx` yang teksnya bisa diedit di Word, Google Docs, atau LibreOffice. Semua proses di browser, tanpa server dan tanpa CDN.

## Batasan yang dipilih pengguna

- Hasil adalah Word dengan teks asli yang bisa diedit, bukan halaman PDF yang ditempel sebagai gambar.
- PDF hasil scan (tanpa teks) tidak bisa dikonversi karena belum ada OCR. Aplikasi menjelaskan terus terang dan tidak mengunduh file kosong.
- Tata letak rumit (tabel, kolom, posisi persis), gambar, link, dan ukuran halaman tidak dipertahankan. Tebal, miring, ukuran huruf, judul, dan paragraf dipertahankan sedapat mungkin.

## Pendekatan

- Teks diambil dengan `pdf.js` (`pdfjs-dist`, dibundel lokal dan dimuat malas hanya saat tab PDF ke Word dibuka) memakai `getTextContent()` per halaman. Worker pdf.js disajikan dari origin sendiri; `isEvalSupported: false` agar tidak butuh `unsafe-eval`.
- Dokumen Word disusun sendiri sebagai paket OOXML minimal (ZIP tanpa kompresi): `[Content_Types].xml`, `_rels/.rels`, `word/document.xml`, `word/styles.xml`, `word/_rels/document.xml.rels`. Tidak menambah library pembuat docx.
- Alternatif yang ditolak:
  - Halaman PDF jadi gambar di Word: tidak bisa diedit dan boros ukuran.
  - Library `docx`: menambah dependensi dan ukuran bundle besar untuk kebutuhan yang sederhana.
  - OCR di browser: terlalu berat dan tidak diminta.

## Perilaku pengguna

- Header punya tiga tab: **Scan ke PDF**, **Kompres PDF**, **PDF ke Word** (`#scan`, `#kompres`, `#word`; tanpa hash = Scan). Pindah tab tidak menghapus state tab lain.
- Alur PDF ke Word:
  1. Tarik/pilih satu file PDF. File non-PDF ditolak dengan pesan.
  2. PDF dibaca di browser: kartu file menampilkan nama, jumlah halaman, ukuran, dan jumlah halaman yang ada teksnya.
  3. Bila tidak ada teks sama sekali (kemungkinan scan): panel ekspor disembunyikan dan muncul pesan jelas bahwa PDF ini tidak punya teks yang bisa diambil dan belum bisa OCR.
  4. Bila ada teks: panel **Atur hasilnya** berisi nama file (bawaan `<nama-asli>.docx`, bisa diedit) dan tombol **Jadikan Word**. Bila sebagian halaman tanpa teks, halaman itu dilewati dan pengguna diberi tahu.
  5. Tombol memproses, mengunduh otomatis, dan menampilkan pesan "Dokumen Word siap diunduh: nama.docx (N halaman, ukuran)."
- PDF terkunci password, rusak, atau 0 halaman dapat pesan yang jelas.
- Semua proses lokal; tidak ada upload dan tidak ada request ke luar origin.

## Aturan teknis

### Ekstraksi teks dan format
- Fungsi murni di `src/word.js` (diuji Vitest): pengelompokan item teks jadi baris, pengelompokan baris jadi paragraf/judul, penyusunan XML, dan penulis ZIP.
- Item `getTextContent()` pdf.js punya `str`, `transform`, `width`, `height`, `fontName`; peta `styles[fontName]` memberi informasi font.
- Baris: item dikelompokkan berdasarkan baseline `transform[5]` dengan toleransi ±0.5 × ukuran huruf, diurutkan kiri ke kanan; spasi disisipkan bila jarak horizontal antar-item > 0.2 × ukuran huruf. Halaman diurutkan atas ke bawah.
- Ukuran huruf baris = ukuran item terbesar yang teksnya signifikan; tebal/miring per item dari gaya font (dideteksi dari nama font pdf.js dan/atau `fontWeight`/`fontStyle` di `styles`).
- Ukuran tubuh dokumen = median berbobot jumlah karakter dari ukuran baris semua halaman.
- Judul: baris dengan ukuran ≥ 1.45 × ukuran tubuh menjadi Heading 1, ≥ 1.15 × menjadi Heading 2. Baris judul berurutan dengan level sama digabung bila jaraknya rapat.
- Paragraf: baris tubuh berurutan digabung dengan spasi kecuali ada jeda vertikal > 1.5 × ukuran baris, baris baru menjorok > 12 pt dibanding baris sebelumnya, atau ganti level judul. Baris sebelumnya berakhiran `-` dan baris berikut diawali huruf kecil digabung tanpa tanda hubung.
- Antar halaman PDF disisipkan page break di Word.

### Dokumen Word
- Paket OOXML minimal: styles `Normal` (Calibri 11 pt), `Heading1` (16 pt tebal), `Heading2` (13 pt tebal), halaman A4 dengan margin 1440 twip.
- Run membawa tebal, miring, dan ukuran (half-point) bila berbeda dari 11 pt; run berurutan dengan format sama digabung.
- Teks di-escape untuk XML; karakter kontrol yang tidak sah di XML dibuang; `xml:space="preserve"` dipakai bila teks punya spasi di tepi/berlebih.
- ZIP ditulis tanpa kompresi (metode STORE) dengan CRC32 dan nama file UTF-8; ukuran file teks tetap kecil.

### Nama file
- `defaultWordBase(sourceName)`: nama asli tanpa `.pdf`, dibersihkan dari karakter terlarang, cadangan `dokumen`.
- `wordFilename(input, sourceName)`: sama seperti alat Kompres, akhiran `.docx`; nama kosong/tidak sah kembali ke bawaan.

## Batasan yang diketahui

- Pdf.js tanpa paket CMap khusus: PDF dengan font CJK/encoding langka yang membutuhkan CMap bawaan Adobe bisa kehilangan sebagian teks. Font Latin dan font yang punya ToUnicode berjalan normal.
- Tabel, kolom koran, header/footer berulang, daftar bernomor, gambar, link, dan ukuran halaman PDF tidak dipertahankan; teks diambil sesuai urutan bacanya.
- PDF scan tidak bisa dikonversi (tanpa OCR).

## Verifikasi

- Unit `tests/word.test.js`: nama file, pengelompokan baris (item sebaris, multi-gaya, spasi), paragraf (jeda, indentasi, tanda hubung, judul H1/H2), escape XML, struktur ZIP/CRC.
- Browser (Playwright + PDF uji buatan):
  - PDF teks digital (surat + judul) menghasilkan `.docx` terunduh dengan nama benar; dibuka ulang dengan python-docx: paragraf, Heading 1/2, tebal/miring, ukuran run sesuai; page break antar halaman.
  - PDF dengan halaman gambar semua: pesan scan, tanpa unduhan.
  - PDF campuran teks + halaman gambar: halaman teks terkonversi, halaman gambar dilewati dan diberitahukan.
  - PDF terkunci password, rusak, file non-PDF: pesan jelas, tanpa crash dan tanpa console error.
  - Ganti file setelah sukses, preset nama file kustom, tab switching menjaga state, drag-and-drop hanya aktif di tab yang tampil.
  - Layout 320/390/768/1280/1440 tanpa overflow, target sentuh ≥ 44 px, teks 200%, mode kurangi gerakan, tanpa request eksternal, tanpa error console.
  - Regresi Scan ke PDF dan Kompres PDF.
- `npm test` dan `npm run build`.
