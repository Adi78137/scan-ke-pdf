# Editorial Terang + Animasi Tipis: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Ganti tampilan Scan ke PDF ke gaya editorial terang ala Second Pen dengan satu aksen oranye bata dan animasi tipis, sebagai dasar semua alat di `alat-pdf`.

**Architecture:** Hanya CSS + markup. `index.html` mendapat header merek, hero baru dengan ilustrasi SVG garis, dan salinan yang sama; `src/style.css` mengganti token lama (pink/teal/kuning/bayangan offset) dengan token editorial, lalu menambah animasi yang menghormati `prefers-reduced-motion`. Tidak ada perubahan pada `src/pdf.js`, `src/image.js`, `src/state.js`, `src/main.js`, atau alur ekspor.

**Tech Stack:** Vite 8, CSS murni, `@fontsource/instrument-serif` (di-bundle lokal, tanpa CDN), Playwright untuk cek visual/layout.

**Spec:** `docs/superpowers/specs/2026-12-28-editorial-redesign-design.md`

## Global Constraints

- Tanpa CDN/aset eksternal; CSP tetap `default-src 'self'`.
- Tanpa pink/teal/kuning; satu aksen `#c64a22`; latar `#ececeb`; tinta `#111214`; tinta lembut `#5a5d62`; kartu `#f7f7f5`; panel ekspor `#151618`; bahaya `#a82e26`.
- Target sentuh ≥44×44 px, tanpa overflow horizontal 320–1440 px, teks 200% tetap rapi.
- Animasi hanya di dalam `@media (prefers-reduced-motion: no-preference)` atau dimatikan di `reduce`; transisi warna tetap boleh.
- Copy aplikasi tetap bahasa Indonesia, tanpa em dash.
- Tidak membuat fitur Kompres PDF atau tab palsu.

## Review Focus

- **Kontras teks kecil di panel gelap** (label field, progress): harus ≥4.5:1 terhadap `#151618`.
- **Animasi masuk tidak boleh menyembunyikan konten** saat `prefers-reduced-motion: reduce` atau saat elemen muncul via `hidden` toggle.
- **Kartu halaman yang di-clone/di-drag** tidak boleh replay animasi masuk tanpa alasan saat reorder.
- **Font gagal dimuat** (offline/blocked): fallback serif tetap enak dibaca dan judul tidak meluap.
- **Elemen sticky/animasi di 320 px dan zoom 200%** tidak menimbulkan scroll horizontal.

---

### Task 1: Token, font, dan kerangka editorial statis

**Files:**
- Modify: `package.json`, `src/style.css`, `index.html`

**Interfaces:**
- Produces: kelas `.site-head`, `.brand`, `.site-nav`, `.hero-art svg`; token CSS `--paper`, `--surface`, `--ink`, `--ink-soft`, `--line`, `--accent`, `--accent-ink`, `--night`, `--night-soft`, `--danger`.

- [x] **Step 1:** Tambah `@fontsource/instrument-serif` ke dependencies (`npm install @fontsource/instrument-serif`) dan impor `@fontsource/instrument-serif/400.css` + `400-italic.css` di `src/style.css`; pindahkan nama font ke `--serif`.
- [x] **Step 2:** Ganti blok `:root` di `src/style.css` ke token baru dan hapus semua pemakaian token lama (`--pink*`, `--teal*`, `--yellow`, `--navy`, `--paper-2` diganti `--surface`/`--paper-2` jika perlu).
- [x] **Step 3:** Di `index.html` tambah `<header class="site-head">` (wordmark "Alat PDF" dengan ikon garis SVG + `<nav class="site-nav">` berisi tab aktif "Scan ke PDF") di atas `.hero`; ubah eyebrow jadi teks kecil dengan titik oranye, judul tetap `Foto surat jadi satu PDF.` tanpa `<em>` pink, hapus `.hero-art` div lama dan ganti dengan SVG garis dua lembar kertas + stempel PDF + titik oranye.
- [x] **Step 4:** Restyle hero, dropzone, notice, daftar halaman, kartu, tombol ikon, panel ekspor, progress, footer, dan dialog potong ke token baru: kartu tanpa bayangan offset, tombol pill, primary oranye di panel gelap, primary tinta di luar panel, sudut 16–20 px, garis 1 px.
- [x] **Step 5:** Jalankan `npm run build` dan `npm test` (harus 43 lulus).

### Task 2: Animasi tipis

**Files:**
- Modify: `src/style.css`

**Interfaces:**
- Consumes: kelas dan token Task 1.

- [x] **Step 1:** Tambah keyframes `rise`, `float`, `card-in`, `dialog-in`, `pulse`; pasang `rise` berjenjang di `.site-head`, `.hero-copy`, `.hero-art`, `.dropzone`; `float` di `.hero-art svg`; `card-in` di `.page-card`; `pulse` di `#progress:not([hidden])::before`.
- [x] **Step 2:** Dialog potong: animasi masuk via `@starting-style` (opacity + scale, `::backdrop` fade) hanya saat `prefers-reduced-motion: no-preference`.
- [x] **Step 3:** Hover/tekan tombol, tab, dropzone (ikon miring saat hover, goyang di `.is-dragover`), dan kartu (naik 2 px + bayangan halus) hanya di `@media (hover: hover)`; transisi 150–450 ms.
- [x] **Step 4:** Pastikan aturan `prefers-reduced-motion: reduce` mematikan animasi/transform tanpa menyembunyikan konten.
- [x] **Step 5:** `npm run build`.

### Task 3: Verifikasi visual dan aksesibilitas

**Files:**
- Modify: `README.md` (tambahan singkat soal font/gaya bila perlu)
- Test: Playwright script sementara di `C:\Users\LENOVO\AppData\Local\Temp\opencode\pw`

- [x] **Step 1:** `npm test` + `npm run build` + `vite preview --port 4173`.
- [x] **Step 2:** Playwright di 320, 390, 768, 1280, 1440 px: cek `scrollWidth <= clientWidth`, target sentuh ≥44 px, screenshot keadaan kosong, ada halaman, panel ekspor, dialog potong (desktop + mobile), tidak ada request eksternal, tidak ada console error.
- [x] **Step 3:** Ulangi alur impor foto → putar → potong → ekspor PDF dari UI dan pastikan PDF benar.
- [x] **Step 4:** Cek kontras token utama (≥4.5:1 untuk teks normal) dan mode `prefers-reduced-motion: reduce` (konten terlihat, tanpa animasi).
- [x] **Step 5:** Matikan preview server, commit semua perubahan (termasuk spec + plan).

## Self-Review

- Spec coverage: token, font, header, hero, dropzone, kartu, panel ekspor, dialog, animasi, reduced motion, verifikasi, semua terpetakan.
- Tidak ada perubahan logika PDF; 43 tes lama tetap jadi jaring aman.
- Satu-satunya dependensi baru: `@fontsource/instrument-serif`.
