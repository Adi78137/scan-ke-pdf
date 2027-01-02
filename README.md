# Alat PDF

Empat alat lokal di browser: gabung beberapa foto surat atau dokumen jadi satu PDF (**Scan ke PDF**), perkecil foto di dalam PDF tanpa mengubah teksnya (**Kompres PDF**), ubah teks PDF jadi dokumen Word yang bisa diedit (**PDF ke Word**), dan kecilkan ukuran file foto ke batas tertentu (**Kecilkan Foto**). Foto HEIC/HEIF dari iPhone juga bisa dipakai di **Scan ke PDF** dan **Kecilkan Foto**; file diubah ke JPEG di browser. Tidak ada foto atau PDF yang dikirim ke internet.

## Menjalankan

1. Klik dua kali `start.bat` (pertama kali akan memasang dependensi), atau jalankan `npm install` lalu `npm run dev`.
2. Buka alamat lokal yang muncul (biasanya `http://localhost:5173`).

Butuh Node.js 22.x.

## Cara pakai

1. Di HP, ketuk kotak unggah untuk memilih foto dari galeri. Di komputer, tarik foto ke kotak atau klik untuk memilih file (JPG, PNG, WebP, atau HEIC; bisa banyak sekaligus). Kalau kertas di foto terlihat jelas, pinggiran meja/latar langsung dipotong otomatis dan kartu diberi label **Dipotong**; kalau tidak yakin, foto dibiarkan utuh.
2. Atur tiap halaman: putar, potong (termasuk **Pakai seluruh foto** untuk membatalkan potongan otomatis), geser urutan (seret kartu di komputer, atau tombol **Geser kiri/kanan**), hapus.
3. Tulis nama file (akhiran `.pdf` ditambahkan otomatis), pilih **Warna asli** atau **Hitam-putih**, **Kualitas foto** **Asli** atau **Pertajam**, ukuran kertas **Ikuti foto** atau **A4**, dan **Margin** tanpa atau 12 mm.
4. Tekan **Jadikan PDF**. File langsung diunduh. Pada **Kualitas foto: Asli** (bawaan), foto JPEG berwarna (meski dipotong atau diputar) ditanam utuh ke PDF tanpa kompresi ulang; hanya mode hitam-putih, PNG/WebP, dan foto ber-EXIF cermin yang dirender ulang sebagai JPEG kualitas 0,95. Pada **Pertajam**, semua halaman dirender ulang (maksimal 4096 px, JPEG kualitas 0,96) dengan kontras ringan dan penajaman halus supaya tulisan lebih tegas.

## Kompres PDF

1. Pindah ke tab **Kompres PDF** di header.
2. Tarik satu file PDF ke kotak unggah atau klik untuk memilihnya. Kartu file menampilkan jumlah halaman, ukuran, dan berapa foto yang bisa dikompres.
3. Tulis nama file (bawaan `<nama-asli>-kompres.pdf`), pilih **Kualitas foto**: **Hemat** (120 DPI, JPEG 0,60), **Seimbang** (bawaan, 150 DPI, 0,76), atau **Tajam** (200 DPI, 0,86).
4. Tekan **Kompres PDF**. File yang lebih kecil langsung diunduh dan panel menampilkan ukuran asli → hasil.

Yang dikompres hanya gambar di dalam PDF: teks, huruf, link, dan ukuran/orientasi halaman tidak diubah, jadi teks tetap bisa dipilih dan dicari. Foto diperkecil agar sisi terpanjangnya tidak melebihi ukuran halaman terpanjang × DPI preset (maksimal 4096 px, gambar kecil tidak diperbesar) lalu disimpan ulang sebagai JPEG; kalau hasilnya tidak lebih kecil, gambar asli dipertahankan.

## PDF ke Word

1. Pindah ke tab **PDF ke Word** di header.
2. Tarik satu file PDF berteks ke kotak unggah atau klik untuk memilihnya. Kartu file menampilkan jumlah halaman, ukuran, dan berapa halaman yang ada teksnya.
3. Tulis nama file (bawaan `<nama-asli>.docx`) lalu tekan **Jadikan Word**. File `.docx` langsung diunduh dan bisa diedit di Word, Google Docs, atau LibreOffice.

Teks diambil dari PDF di browser lalu disusun ulang menjadi paragraf dan judul: baris yang berdekatan digabung jadi satu paragraf, baris yang lebih besar dari teks utama jadi Heading 1 atau Heading 2, tebal/miring/ukuran huruf dipertahankan sedapat mungkin, dan antar halaman PDF diberi page break. Tabel, kolom, gambar, link, header/footer berulang, daftar bernomor, dan ukuran halaman tidak ikut terbawa. PDF hasil scan atau foto tanpa teks tidak bisa diubah karena belum ada OCR; halaman tanpa teks di PDF campuran dilewati dan diberitahukan. PDF terkunci password, rusak, atau bukan PDF ditolak dengan pesan.

## Kecilkan Foto

1. Pindah ke tab **Kecilkan Foto** di header.
2. Tarik satu foto JPG, PNG, WebP, atau HEIC ke kotak unggah atau klik untuk memilihnya. Kartu file menampilkan dimensi dan ukuran aslinya.
3. Tulis nama file (bawaan `<nama-asli>-kecil`) dan isi **Target ukuran** dalam KB (bawaan 600 KB, rentang 10–51.200 KB). Akhiran mengikuti hasil: `.jpg` untuk foto yang dikompres atau berasal dari HEIC, format asli untuk foto biasa yang sudah di bawah target.
4. Tekan **Kecilkan Foto**. Kalau hasilnya muat, file langsung diunduh dan panel menampilkan ukuran asli → hasil beserta dimensi barunya.

Cara kerjanya: foto dibaca dengan menghormati rotasi EXIF, lalu dicoba sebagai JPEG kualitas 0,82 pada resolusi penuh. Kalau belum muat, dimensi diperkecil proporsional (sisi terpanjang minimal 160 px) sampai muat; setelah muat, kualitas dicoba dinaikkan ke 0,88 lalu 0,93 bila masih di bawah target. Kalau di resolusi minimum masih belum muat, kualitas diturunkan bertahap sampai 0,20. Foto yang sudah di bawah target diunduh apa adanya tanpa diubah (akhiran nama file ikut format aslinya, misalnya `.png`), kecuali foto HEIC: HEIC selalu diubah dulu ke JPEG kualitas 0,95, dan kalau hasilnya sudah muat target, JPEG itu langsung diunduh tanpa dikompres ulang. PNG transparan dan HEIC transparan diberi latar putih saat diubah jadi JPEG.

## Yang perlu diketahui

- Ukuran halaman bisa **Ikuti foto** (halaman seukuran fotonya, 1 px = 1 pt) atau **A4** (foto dimuat utuh dan ditengahkan; orientasi A4 mengikuti foto). Margin 12 mm di tiap sisi bisa dipilih untuk keduanya.
- Rotasi EXIF dari kamera HP dihormati, jadi foto potret tidak tampil miring.
- Potong otomatis hanya ada di **Scan ke PDF** dan hanya memotong lurus sejajar foto (tanpa koreksi perspektif): kertas miring tetap miring dengan sedikit latar di sudut kotak. Deteksi memakai salinan kecil foto, lalu hasilnya dipakai untuk pratinjau dan PDF. Foto yang kertasnya tidak yakin dikenali (foto full-bleed, dua kertas, latar ramai, latar putih serupa kertas, bayangan hampir menutup semua kertas) dibiarkan utuh tanpa label. Kertas dengan bingkai atau pita gelap penuh di tepi kertas bisa terpotong di dalam bingkai, dan benda terang segi empat yang bukan kertas (misalnya layar putih) bisa ikut terdeteksi; kembalikan lewat **Potong** lalu **Pakai seluruh foto**.
- Semua proses terjadi di memori browser. Menutup atau memuat ulang tab menghapus daftar halaman.
- Foto HEIC/HEIF (format bawaan kamera iPhone) didukung di **Scan ke PDF** dan **Kecilkan Foto**. File dikenali dari isinya, bukan dari ekstensi, lalu diubah ke JPEG kualitas 0,95 di browser memakai `libheif` (WASM, lisensi LGPL-3.0) yang berjalan di Web Worker terpisah dan baru dimuat saat ada file HEIC. Karena memuat decodernya, file HEIC pertama butuh ~1–3 detik tambahan; foto 12 MP selesai sekitar 2–4 detik. File HEIC tidak pernah dikirim ke internet dan tidak memakai server.
- Hasil ubahan HEIC selalu JPEG: rotasi dari kamera sudah diterapkan, bagian transparan jadi putih, dan metadata (lokasi, kamera, tanggal) hilang. Di **Scan ke PDF**, foto HEIC yang sudah jadi JPEG lalu diperlakukan seperti foto JPEG biasa (termasuk deteksi potong otomatis dan ekspor **Asli** tanpa kompresi ulang). File selain JPG/PNG/WebP/HEIC atau file rusak (termasuk HEIC rusak) ditolak dengan pesan; file lain tetap diproses.
- Kualitas ekspor: dengan **Asli**, foto JPEG berwarna ditanam apa adanya (resolusi penuh, tanpa kompresi ulang) termasuk saat dipotong, diputar, atau punya orientasi EXIF; pemotongan dan putaran diatur lewat transformasi PDF. Yang dibuang hanya metadata GPS/kamera. Halaman yang pikselnya memang harus diubah (mode hitam-putih, PNG/WebP, EXIF cermin) ditulis ulang pada kualitas 0,95 dengan sisi terpanjang maksimal 4096 px.
- **Pertajam** tidak menambah resolusi atau memulihkan foto buram; ia hanya menaikkan kontras sedikit (1,06 untuk warna, 1,2 untuk hitam-putih) dan menajamkan tepi secara halus (tanpa koreksi warna, jadi cap dan tanda tangan tidak bergeser warna). Untuk arsip yang harus persis aslinya, pakai **Asli**.
- Ukuran kecil di PDF A4 bisa karena foto aslinya memang beresolusi rendah (misalnya hasil kompresi chat); resolusi tidak bisa ditambah oleh aplikasi.
- Tampilan memakai Instrument Serif untuk judul; fontnya dibundel di aplikasi (lisensi SIL OFL), tanpa CDN. Animasi halus otomatis mati kalau perangkat memilih kurangi gerakan.
- **Kompres PDF** menangani gambar JPEG dan PNG/Flate 8-bit RGB/grayscale. Gambar berformat khusus (JPEG 2000, JBIG2, CCITT, CMYK, 16-bit) dan gambar transparan/ber-mask dibiarkan utuh dan dihitung sebagai gambar dilewati.
- PDF yang isinya teks semua tidak bisa dikecilkan tanpa mengubah teks menjadi gambar, jadi aplikasi menjelaskan itu dan tidak mengunduh file. PDF yang sudah kecil atau gambarnya tidak bisa dihemat juga tidak diunduh bila hasilnya tidak lebih kecil.
- PDF terkunci password, rusak, atau bukan PDF ditolak dengan pesan. PDF bertanda tangan digital akan kehilangan tanda tangannya bila isinya diubah (file asli tidak pernah disentuh).
- **PDF ke Word** memakai `pdf.js` yang dibundel lokal dan baru dimuat saat tab **PDF ke Word** dibuka. PDF dengan font CJK atau encoding langka yang butuh paket CMap tambahan bisa kehilangan sebagian teks; font Latin dan font dengan peta ToUnicode berjalan normal.
- **Kecilkan Foto** menghitung 1 KB = 1.000 byte, jadi hasil dengan target 600 KB selalu di bawah 600.000 byte (aman untuk situs yang memakai 1 KB = 1.000 maupun 1.024 byte). Foto yang dikompres selalu ditulis ulang sebagai JPEG: rotasi EXIF diterapkan ke piksel dan metadata seperti lokasi, kamera, serta tanggal dihapus. Foto yang sudah di bawah target diunduh apa adanya lengkap dengan metadatanya.
- **Kecilkan Foto** memproses satu foto per kali; untuk beberapa foto, ulangi dengan foto berikutnya. Target sangat kecil (misalnya 10 KB) bisa menurunkan resolusi sampai 160 px pada sisi terpanjang dan kualitas 0,20. Kalau target tetap tidak tercapai, aplikasi menampilkan hasil terkecil dan tidak mengunduh file. Format yang tidak didukung (misalnya AVIF atau file rusak) ditolak dengan pesan. Foto HEIC yang sudah diubah ke JPEG tetap dihitung memakai ukuran file HEIC asli di panel, dan pemrosesan HEIC yang sangat besar (24–48 MP) bisa terasa lambat di HP kelas bawah.
- Pindah tab di header tidak menghapus halaman atau file yang sudah dimuat di tab lain.

## Perintah

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Jalankan server lokal |
| `npm test` | Jalankan tes logika dan pembuat PDF |
| `npm run build` | Buat versi produksi di `dist/` |
| `npm run preview` | Jalankan versi produksi |
