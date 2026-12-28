# Scan ke PDF

Gabung beberapa foto surat atau dokumen jadi satu file PDF, sepenuhnya di browser. Tidak ada foto yang dikirim ke internet.

## Menjalankan

1. Klik dua kali `start.bat` (pertama kali akan memasang dependensi), atau jalankan `npm install` lalu `npm run dev`.
2. Buka alamat lokal yang muncul (biasanya `http://localhost:5173`).

Butuh Node.js 22.x.

## Cara pakai

1. Di HP, ketuk kotak unggah untuk memilih foto dari galeri. Di komputer, tarik foto ke kotak atau klik untuk memilih file (JPG, PNG, atau WebP; bisa banyak sekaligus).
2. Atur tiap halaman: putar, potong, geser urutan (seret kartu di komputer, atau tombol **Geser kiri/kanan**), hapus.
3. Tulis nama file (akhiran `.pdf` ditambahkan otomatis), pilih **Warna asli** atau **Hitam-putih**, ukuran kertas **Ikuti foto** atau **A4**, dan **Margin** tanpa atau 12 mm.
4. Tekan **Jadikan PDF**. File langsung diunduh. Foto JPEG yang tidak diubah disalin utuh ke PDF; halaman yang dipotong, diputar, atau diubah ke hitam-putih disimpan ulang sebagai JPEG kualitas 0,95.

## Yang perlu diketahui

- Ukuran halaman bisa **Ikuti foto** (halaman seukuran fotonya, 1 px = 1 pt) atau **A4** (foto dimuat utuh dan ditengahkan; orientasi A4 mengikuti foto). Margin 12 mm di tiap sisi bisa dipilih untuk keduanya.
- Rotasi EXIF dari kamera HP dihormati, jadi foto potret tidak tampil miring.
- Semua proses terjadi di memori browser. Menutup atau memuat ulang tab menghapus daftar halaman.
- Foto yang tidak bisa dibaca browser (misalnya HEIC atau file rusak) ditolak dengan pesan; file lain tetap diproses.
- Kualitas ekspor: foto JPEG yang tidak dipotong, tidak diputar, dan tetap berwarna ditanam apa adanya (resolusi penuh, tanpa kompresi ulang), hanya metadata GPS/kamera yang dibuang. Halaman yang diolah (potong, putar, EXIF miring, PNG/WebP, hitam-putih) ditulis ulang pada kualitas 0,95 dengan sisi terpanjang maksimal 4096 px.
- Ukuran kecil di PDF A4 bisa karena foto aslinya memang beresolusi rendah (misalnya hasil kompresi chat); resolusi tidak bisa ditambah oleh aplikasi.

## Hosting di Vercel lewat GitHub

Aplikasi ini hanya file statis, jadi bisa di-host gratis di Vercel dan dibuka dari HP. Foto tetap diproses di browser pengunjung dan tidak dikirim ke Vercel.

1. Buat repositori baru di github.com (misalnya `scan-ke-pdf`), Private atau Public sama-sama bisa.
2. Dorong folder ini ke repositori tersebut:

   ```powershell
   git remote add origin https://github.com/<username>/scan-ke-pdf.git
   git push -u origin main
   ```

3. Buka `vercel.com/new`, masuk, lalu **Import** repositori tadi.
4. Biarkan pengaturan terdeteksi otomatis (Framework Vite, Build Command `npm run build`, Output Directory `dist`), lalu klik **Deploy**. Versi Node mengikuti `package.json` (22.x).
5. Setiap `git push` ke `main` berikutnya otomatis di-deploy ulang. Buka URL `https://<nama-proyek>.vercel.app` di HP, lalu bisa ditambahkan ke layar utama.

## Perintah

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Jalankan server lokal |
| `npm test` | Jalankan tes logika dan pembuat PDF |
| `npm run build` | Buat versi produksi di `dist/` |
| `npm run preview` | Jalankan versi produksi |
