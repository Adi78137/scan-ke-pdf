# Potong pinggiran otomatis di Scan ke PDF

Tanggal: 2026-12-30
Status: selesai

## Tujuan

Saat pengguna menambahkan foto ke **Scan ke PDF**, kertas di foto dikenali otomatis dan pinggiran meja, lantai, atau seprai di luarnya dipotong. Pratinjau dan PDF yang diunduh sudah rapi tanpa langkah tambahan.

## Batasan yang dipilih pengguna

- Pemotongan otomatis saja, tanpa koreksi perspektif: kertas miring tetap miring, potongan mengikuti kotak sejajar sumbu foto.
- Kalau ragu, foto dibiarkan utuh. Lebih baik tidak terpotong daripada salah potong.
- Hanya **Scan ke PDF** yang berubah. Rotasi, **Pertajam**, ukuran A4, margin, tombol **Potong** manual, dan **Pakai seluruh foto** tetap seperti sebelumnya.

## Pendekatan

- Modul murni `src/autocrop.js`: `detectPaperCrop(data, width, height)` menerima piksel RGBA dan mengembalikan `{ x, y, w, h }` ternormalisasi atau `null`. Diuji Vitest tanpa DOM.
- `detectBitmapCrop(bitmap)` menggambar bitmap yang sudah di-decode ke canvas kecil (sisi terpanjang 256 px, sudah mengikuti rotasi EXIF) lalu memanggil fungsi murni. Koordinat hasil sejajar dengan `sourceRect`/`placeJpegLayout`, jadi potongan langsung dipakai di pratinjau dan PDF.
- Langkah deteksi:
  1. Skor kertas per piksel: `max(R,G,B) × (1 − saturasi)²`, lalu blur kotak 3×3. Kertas terang dan netral bernilai tinggi; meja kayu, kain, dan benda berwarna turun karena saturasi. Kertas yang kena bayangan tetap netral sehingga skornya tidak hilang.
  2. Ambang Otsu pada skor memisahkan kertas dari latar.
  3. Cincin terluar 2% foto diperiksa: kalau ≥ 78% dianggap kertas, foto dianggap full-bleed (foto dokumen penuh) dan dibiarkan utuh.
  4. Komponen terhubung terbesar diambil sebagai kandidat. Kandidat tumbuh ke piksel lebih redup (`> 0.6 × Otsu`, minimal 28) yang tersambung, untuk menarik kembali sisi kertas yang kena bayangan.
  5. Kandidat (versi tumbuh dulu, lalu versi asli sebagai cadangan) lolos hanya jika: luas 5–90% foto, menyentuh paling banyak satu tepi foto, beda rata-rata skor dengan latar ≥ 20, kotak ≤ 96% foto, tidak ada komponen terang lain yang berarti di luar kotak, convex hull terisi segi empat ≥ 0.93, dan rasio sisi kotak minimum ≤ 5.5. Kotak akhir dilebarkan 1 px kerja agar tepi kertas tidak teriris.
  6. Gagal satu syarat berarti `null` dan foto tampil utuh.
- Di `src/main.js`, `addFiles` memakai bitmap yang sudah di-decode (tanpa decode dua kali) sebelum `bmp.close()`; hasil `null` atau error deteksi tidak menggagalkan impor. Hasil dipasang lewat `setCrop` supaya aturan clamp dan "kotak penuh = tanpa potongan" tetap sama dengan potongan manual.

## Perilaku pengguna

- Menambah foto yang kertasnya terlihat jelas langsung memberi kartu berlabel **Dipotong**, pratinjau sudah terpotong, dan PDF memakai potongan itu.
- Pesan setelah menambah menyebut jumlah foto yang dipotong otomatis, misalnya "2 foto ditambahkan. 1 dipotong otomatis."
- Foto yang tidak yakin (full-bleed, dua kertas, latar ramai, latar terang serupa kertas, kertas sangat miring atau dekat tepi) tampil utuh tanpa label.
- Tombol **Potong** tetap bisa mengubah kotak kapan saja; **Pakai seluruh foto** di dialog mengembalikan foto utuh.

## Batasan yang diketahui

- Tidak ada koreksi perspektif; kertas miring menyisakan sedikit latar di sudut-sudut kotak.
- Kertas dengan bingkai atau pita gelap penuh selebar kertas tepat di tepi kertas bisa terpotong di dalam bingkai (bagian gelap dianggap latar).
- Benda terang segi empat yang bukan kertas (misalnya layar putih atau buku putih) bisa ikut terdeteksi sebagai kertas; pengguna bisa mengembalikannya lewat **Pakai seluruh foto**.
- Latar yang sangat mirip kertas (putih di atas putih) atau bayangan yang menutup hampir seluruh kertas biasanya dibiarkan utuh.
- Tidak ada OCR atau pembersihan bayangan; potongan hanya geometri.

## Verifikasi

- Unit `tests/autocrop.test.js`: kertas di meja kayu dan kain biru, sisi kertas kena bayangan, kertas miring (kotak pembatas), teks dan blok gelap di kertas diabaikan, kertas terpotong satu tepi foto, full-bleed, putih di atas seprai putih, dua kertas, piring bundar, jendela terang di luar kertas, benda gelap di meja terang, kertas mungil, gambar seragam, input tidak sah.
- Evaluasi lokal di luar repo dengan 12 foto nyata (Wikimedia/Flickr lewat Openverse) dan 16 foto sintetis: kertas bersih di meja kayu, kain, meja gelap, karpet, bayangan, dan kemiringan 8°/25° terpotong tepat; foto berantakan, tumpukan, full-bleed, dan putih di atas putih dibiarkan utuh.
- Browser (Playwright): foto meja+surat otomatis berlabel **Dipotong** dengan ukuran pratinjau dan PDF sesuai potongan; foto full-bleed lama tetap utuh tanpa label; **Pakai seluruh foto** mengembalikan utuh; rotasi, A4, margin, hitam-putih, **Pertajam** tetap bekerja dengan potongan otomatis; tata letak 390/1280, tanpa error konsol; regresi **Kompres PDF** dan **PDF ke Word**.
- `npm test` dan `npm run build`.
