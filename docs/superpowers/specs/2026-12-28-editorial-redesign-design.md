# Desain ulang: editorial terang + animasi tipis

Tanggal: 2026-12-28
Status: disetujui dan selesai

## Alasan

Tampilan lama (krem, pink, teal, kartu bergaya stiker) terasa main-main untuk alat dokumen. Referensi **Second Pen** dipilih pengguna: latar terang abu-kertas, judul serif besar, garis tipis, tombol pill hitam, satu aksen kecil. Referensi **Simmer** memberi aksen oranye hangat. Gaya ini dipakai untuk semua alat di `alat-pdf`, termasuk **Kompres PDF** nanti.

## Ruang lingkup

- Ubah tampilan **Scan ke PDF** yang ada sekarang ke gaya baru.
- Siapkan header/merek `Alat PDF` dengan tempat tab alat; tab **Kompres PDF** baru ditambahkan saat fiturnya dibuat.
- **Bukan** bagian dari perubahan ini: fitur kompres PDF, perubahan logika ekspor, perubahan tata letak mobile yang sudah lolos uji.

## Token gaya

| Peran | Nilai |
|---|---|
| Latar halaman | `#ececeb` (abu kertas sejuk) |
| Permukaan kartu/dropzone | `#f7f7f5` |
| Tinta utama | `#111214` |
| Tinta lembut | `#5a5d62` |
| Garis | `#c9cbcd` / tinta 12% |
| Aksen (satu-satunya) | `#c64a22` oranye bata, teks putih di atasnya (kontras ±4,8:1) |
| Bahaya | `#a82e26` tetap untuk tombol hapus |
| Panel ekspor | tinta `#151618` dengan teks kertas `#ececeb` |

- **Judul/heading**: Instrument Serif (di-bundle lokal lewat `@fontsource/instrument-serif`, bukan CDN; fallback Palatino/Georgia). Tegas, editorial, tanpa italic dekoratif.
- **Teks isi, tombol, form**: system sans (sama seperti sekarang).
- Bentuk: sudut kartu 16–20 px, tombol pill (`999px`), garis 1 px. Tidak ada bayangan offset tebal ala komik. Bayangan hanya halus saat hover (`0 10px 24px rgba(17,18,20,.08)`).

## Komponen

- **Header** (`<header class="site-head">`): wordmark kecil + ikon garis sederhana di kiri, tab alat di kanan (sekarang hanya "Scan ke PDF" aktif), garis bawah 1 px. Di mobile tab tetap muat satu baris.
- **Hero**: eyebrow kecil dengan titik aksen, judul serif besar "Foto surat jadi satu PDF." (tanpa warna pink), paragraf lede abu. Ilustrasi tumpukan kertas diganti gambar garis tipis (SVG inline): dua lembar kertas bergaris + stempel "PDF", satu titik oranye. Tetap `aria-hidden`, disembunyikan di mobile seperti sekarang.
- **Dropzone**: kartu terang bergaris putus-putus tipis, ikon dalam lingkaran/kotak bergaris (bukan kuning). Saat dragover: latar sedikit hangat, garis jadi tinta, ikon bergoyang pelan.
- **Kartu halaman**: permukaan terang, garis 1 px, nomor halaman sebagai lingkaran bergaris tinta, badge netral dengan garis tipis. Tombol aksi bergaris tipis; hover latar abu, tombol hapus tetap merah saat hover.
- **Panel ekspor**: kartu tinta gelap, judul serif terang, field nama file terang, segmented control track `#232528` dengan opsi aktif latar kertas/teks tinta. Tombol utama **Jadikan PDF** pill oranye dengan teks putih; di luar panel (dialog potong) tombol utama pill tinta.
- **Dialog potong**: latar kertas, garis tinta tipis, handle potong oranye dengan garis putih.
- **Footer**: teks kecil abu, garis atas tipis.
- **Tab alat**: gaya tautan pill/garis bawah untuk alat aktif dan alat lain; disiapkan di CSS walau baru satu tab yang tampil.

## Animasi (tipis, hormati `prefers-reduced-motion`)

Semua durasi 150–450 ms, easing `cubic-bezier(.2,.7,.2,1)`, hanya `transform`/`opacity`/`background`/`border-color`.

- Masuk halaman: header, hero, dropzone muncul berurutan dengan fade + naik 8 px (stagger 60 ms, sekali saja).
- Ilustrasi hero mengambang pelan (naik-turun 4 px, 6 dtk, bolak-balik).
- Tombol: hover naik 1 px/geser warna, tekan turun 1 px; link tab garis bawahnya tumbuh dari kiri.
- Dropzone hover: garis menggelap, ikon miring 3°; dragover: ikon bergoyang pelan.
- Kartu halaman baru: fade + scale 0.98→1 dalam 220 ms. Hover (pointer saja): naik 2 px + bayangan halus. Tidak ada animasi keluar saat hapus (tetap instan).
- Panel ekspor/progress: fade + naik saat pertama muncul; saat mengekspor, titik oranye berdenyut pelan di samping teks progress.
- Dialog potong: panel scale 0.98→1 + backdrop fade saat terbuka.
- Tidak ada parallax, scroll-jacking, atau animasi loop yang mencolok.

## Batasan yang tetap dijaga

- Semua aset dari `self` (font di-bundle, tanpa CDN) sesuai CSP yang ada.
- Target sentuh ≥44×44 px, tidak ada overflow horizontal 320–1440 px, teks 200% tetap rapi, layout mobile (kartu baris + tombol berlabel) tidak berubah.
- Kontras teks AA; focus-visible 3 px offset.
- `prefers-reduced-motion: reduce` mematikan semua animasi/transisi.

## Verifikasi

- `npm test` dan `npm run build`.
- Playwright di 320, 390, 768, 1280, 1440 px: tidak ada overflow, target sentuh ≥44 px, dialog potong muat, alur impor/putar/potong/ekspor jalan tanpa error console, hanya request same-origin.
- Screenshot desktop + mobile untuk cek visual, termasuk keadaan kosong, ada halaman, dan panel ekspor.
- Cek kontras token utama dan `prefers-reduced-motion`.

## File yang disentuh

- `index.html` (header, hero, salinan, ikon SVG)
- `src/style.css` (token, komponen, animasi, responsive)
- `package.json` (+ `@fontsource/instrument-serif`)
- `src/main.js` hanya bila perlu kelas/status baru (diutamakan tidak berubah)
- `README.md` (catatan gaya/font bila perlu)
