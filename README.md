# Scan ke PDF

Gabung beberapa foto surat atau dokumen jadi satu file PDF, sepenuhnya di browser. Tidak ada foto yang dikirim ke internet.

## Menjalankan

1. Klik dua kali `start.bat` (pertama kali akan memasang dependensi), atau jalankan `npm install` lalu `npm run dev`.
2. Buka alamat lokal yang muncul (biasanya `http://localhost:5173`).

Butuh Node.js 20.19+ atau 22.12+.

## Cara pakai

1. Tarik foto ke kotak unggah, atau klik untuk memilih file (JPG, PNG, atau WebP; bisa banyak sekaligus).
2. Atur tiap halaman: putar, potong, geser urutan (seret kartu atau tombol panah), hapus.
3. Tulis nama file (akhiran `.pdf` ditambahkan otomatis) dan pilih **Warna asli** atau **Hitam-putih**.
4. Tekan **Jadikan PDF**. File langsung diunduh; halaman yang terpotong disimpan ulang sebagai JPEG kualitas 0,9.

## Yang perlu diketahui

- Tiap halaman PDF seukuran fotonya. Di panel ekspor pilih **Penuh** (tanpa margin) atau **Margin tipis** (4 mm di tiap sisi).
- Rotasi EXIF dari kamera HP dihormati, jadi foto potret tidak tampil miring.
- Semua proses terjadi di memori browser. Menutup atau memuat ulang tab menghapus daftar halaman.
- Foto yang tidak bisa dibaca browser (misalnya HEIC atau file rusak) ditolak dengan pesan; file lain tetap diproses.
- Sisi terpanjang gambar dibatasi 3000 px saat ekspor supaya PDF tetap ringan.

## Perintah

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Jalankan server lokal |
| `npm test` | Jalankan tes logika dan pembuat PDF |
| `npm run build` | Buat versi produksi di `dist/` |
| `npm run preview` | Jalankan versi produksi |
